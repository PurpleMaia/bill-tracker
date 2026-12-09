import { ApiError } from '@/lib/core/errors';

/**
 * Why an AI summary request failed, in words a user can act on. Pure — the
 * LLM service classifies the raw SDK error here, and the fetch arm uses the
 * same wording when a proxy answers instead of our route.
 *
 * Before this, every failure became one generic 502 "Couldn't summarize", so a
 * down model server and a cut-off answer looked identical.
 */
export type AiFailureReason =
  | 'unreachable' // connection refused / gateway says the model server is down
  | 'timeout' // no answer in time
  | 'rate_limited' // our click-spam limit, or the provider's 429
  | 'not_configured' // no model name set on this deploy
  | 'rejected' // provider refused our credentials
  | 'too_long' // document exceeds the model's context window
  | 'upstream_error' // any other error status from the provider
  | 'bad_response' // HTTP 200, but the body is not a chat completion (proxy/login/maintenance page)
  | 'thinking_only' // a reasoning model spent its whole budget thinking, wrote no answer
  | 'empty'; // a real completion with no text

const UNREACHABLE_MESSAGE =
  'The AI server could not be reached. It may be down. Please try again later.';
const TIMEOUT_MESSAGE = 'The AI server took too long to respond. Please try again later.';
const RATE_LIMITED_MESSAGE = 'Too many AI summaries were requested at once. Wait a minute and try again.';

/** HTTP status our route answers with, per reason. */
const RESPONSE_STATUS: Record<AiFailureReason, number> = {
  unreachable: 503,
  timeout: 504,
  rate_limited: 429,
  not_configured: 503,
  rejected: 502,
  too_long: 422,
  upstream_error: 502,
  bad_response: 502,
  thinking_only: 502,
  empty: 502,
};

export function aiFailureMessage(reason: AiFailureReason, upstreamStatus?: number): string {
  const http = upstreamStatus ? ` (HTTP ${upstreamStatus})` : '';
  switch (reason) {
    case 'unreachable':
      return UNREACHABLE_MESSAGE;
    case 'timeout':
      return TIMEOUT_MESSAGE;
    case 'rate_limited':
      return RATE_LIMITED_MESSAGE;
    case 'not_configured':
      return "AI summaries aren't set up on this server yet.";
    case 'rejected':
      return `The AI server refused this app's request${http}. An admin needs to check the AI settings.`;
    case 'too_long':
      return 'This document is too long for the AI model to summarize.';
    case 'upstream_error':
      return `The AI server returned an error${http}. Please try again later.`;
    case 'bad_response':
      return "The AI server sent back something that isn't an AI answer. It may be down or misconfigured. Please try again later.";
    case 'thinking_only':
      return 'The AI model used up its answer length thinking and never wrote the summary. An admin needs to turn off thinking on the model server.';
    case 'empty':
      return 'The AI server sent back an empty answer. Please try again later.';
  }
}

/** An AI failure as a typed ApiError, so routes and actions map it unchanged. */
export class AiServiceError extends ApiError {
  constructor(
    public reason: AiFailureReason,
    public upstreamStatus?: number,
    message: string = aiFailureMessage(reason, upstreamStatus),
  ) {
    super(`AI_${reason.toUpperCase()}`, RESPONSE_STATUS[reason], message);
    this.name = 'AiServiceError';
  }
}

// Gateway codes (Cloudflare 52x, nginx 502/503) that mean "nothing answered".
const UNREACHABLE_STATUSES = new Set([502, 503, 520, 521, 523, 530]);
// Codes that mean "something answered, but too late".
const TIMEOUT_STATUSES = new Set([408, 504, 522, 524]);
const CONTEXT_TOO_LONG = /context length|context window|maximum context|too many tokens|prompt is too long|too long/i;

/**
 * Classifies an error thrown by the OpenAI SDK (or fetch underneath it).
 * Duck-typed on `name`, `status`, `code` and `message` so this stays pure and
 * testable without importing the SDK.
 */
export function classifyAiError(error: unknown): { reason: AiFailureReason; upstreamStatus?: number } {
  const e = (error ?? {}) as { name?: string; status?: number; code?: string; message?: string; cause?: unknown };
  const name = e.name ?? '';
  const status = typeof e.status === 'number' ? e.status : undefined;
  const code = e.code ?? (e.cause as { code?: string } | undefined)?.code ?? '';

  if (name === 'APIConnectionTimeoutError' || name === 'AbortError' || name === 'TimeoutError' || code === 'ETIMEDOUT') {
    return { reason: 'timeout' };
  }
  if (status !== undefined) {
    if (TIMEOUT_STATUSES.has(status)) return { reason: 'timeout', upstreamStatus: status };
    if (UNREACHABLE_STATUSES.has(status)) return { reason: 'unreachable', upstreamStatus: status };
    if (status === 429) return { reason: 'rate_limited', upstreamStatus: status };
    if (status === 401 || status === 403) return { reason: 'rejected', upstreamStatus: status };
    if ((status === 400 || status === 413) && CONTEXT_TOO_LONG.test(e.message ?? '')) {
      return { reason: 'too_long', upstreamStatus: status };
    }
    return { reason: 'upstream_error', upstreamStatus: status };
  }
  // No HTTP status: the connection itself failed (refused, DNS, reset).
  if (name === 'APIConnectionError' || /ECONNREFUSED|ENOTFOUND|ECONNRESET|EAI_AGAIN|EHOSTUNREACH/.test(code)) {
    return { reason: 'unreachable' };
  }
  return { reason: 'upstream_error' };
}

/**
 * Message for a failed summary request as the browser saw it. Our route always
 * sends a JSON `error`; when it is missing, a proxy in front of the app (nginx,
 * Cloudflare) answered instead — usually because the request ran past its
 * timeout or the app was unreachable — so say that rather than "failed".
 */
export function describeSummaryHttpFailure(status: number, bodyError: string | undefined, fallback: string): string {
  if (bodyError) return bodyError;
  if (TIMEOUT_STATUSES.has(status)) return TIMEOUT_MESSAGE;
  if (UNREACHABLE_STATUSES.has(status)) return UNREACHABLE_MESSAGE;
  if (status === 429) return RATE_LIMITED_MESSAGE;
  return fallback;
}

// A reasoning model that ignores /no_think writes "<think>…</think>" into the
// content when the server has no reasoning parser.
const THINK_BLOCK = /<think>[\s\S]*?(?:<\/think>|$)/gi;

export type CompletionReading =
  | { ok: true; text: string; truncated: boolean }
  | { ok: false; reason: 'bad_response' | 'thinking_only' | 'empty'; detail: Record<string, unknown> };

/** Longest stretch of model output copied into a log line. */
export const LOG_OUTPUT_MAX_CHARS = 2000;

/**
 * Model output trimmed for a log line: the start and the end, since a failure
 * usually shows at the end (where it stopped) and the start shows what it
 * was attempting. Bill text and model output are public-record content, not
 * personal data, so they are safe to log.
 */
export function clipForLog(text: string | null | undefined, max = LOG_OUTPUT_MAX_CHARS): string {
  const t = text ?? '';
  if (t.length <= max) return t;
  const half = Math.floor(max / 2);
  return `${t.slice(0, half)}\n…[${t.length - max} chars omitted]…\n${t.slice(-half)}`;
}

/**
 * Reads the answer out of a chat-completion response, or says precisely why
 * there is none. `detail` describes the response for the server log, including
 * what the model wrote (clipped), so a failure can be diagnosed from the log.
 */
export function readCompletion(response: unknown): CompletionReading {
  const choices = (response as { choices?: unknown } | null)?.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    return {
      ok: false,
      reason: 'bad_response',
      detail: {
        responseType: typeof response,
        keys: response && typeof response === 'object' ? Object.keys(response).slice(0, 10) : undefined,
        // A string body = the server answered with HTML or text, not JSON.
        // What actually came back: an HTML page, an error object, ...
        body: clipForLog(typeof response === 'string' ? response : safeJson(response)),
      },
    };
  }

  const choice = choices[0] as {
    finish_reason?: string | null;
    message?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null };
  };
  const raw = choice.message?.content ?? '';
  const text = raw.replace(THINK_BLOCK, '').trim();
  const reasoning = choice.message?.reasoning_content ?? choice.message?.reasoning ?? '';
  const finishReason = choice.finish_reason ?? null;

  if (text) return { ok: true, text, truncated: finishReason === 'length' };

  const thoughtInContent = raw.trim().length > 0; // it was all <think>
  const detail = {
    finishReason,
    contentChars: raw.length,
    reasoningChars: reasoning.length,
    hasMessage: !!choice.message,
    content: clipForLog(raw),
    reasoning: clipForLog(reasoning),
    usage: describeUsage(response),
  };
  if (thoughtInContent || reasoning.trim().length > 0) {
    return { ok: false, reason: 'thinking_only', detail };
  }
  return { ok: false, reason: 'empty', detail };
}

function safeJson(value: unknown): string {
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}

/**
 * Token counts from a completion's `usage`, for the log. promptTokens is how
 * much of the context window the input (system prompt + document) took;
 * completionTokens is the output, which max_tokens caps — reasoning included.
 */
export function describeUsage(response: unknown): {
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
} | undefined {
  const usage = (response as { usage?: Record<string, unknown> } | null)?.usage;
  if (!usage || typeof usage !== 'object') return undefined;
  const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
  const details = usage.completion_tokens_details as Record<string, unknown> | undefined;
  return {
    promptTokens: num(usage.prompt_tokens),
    completionTokens: num(usage.completion_tokens),
    reasoningTokens: num(details?.reasoning_tokens),
  };
}
