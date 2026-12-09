import { describe, it, expect } from 'vitest';
import {
  AiServiceError,
  aiFailureMessage,
  classifyAiError,
  describeSummaryHttpFailure,
  readCompletion,
  clipForLog,
  describeUsage,
} from '@/lib/ai/ai-errors';

describe('classifyAiError', () => {
  it('treats the SDK timeout as a timeout', () => {
    expect(classifyAiError({ name: 'APIConnectionTimeoutError' }).reason).toBe('timeout');
  });

  it('treats a refused connection as unreachable', () => {
    expect(classifyAiError({ name: 'APIConnectionError' }).reason).toBe('unreachable');
    expect(classifyAiError({ message: 'x', cause: { code: 'ECONNREFUSED' } }).reason).toBe('unreachable');
  });

  it('treats gateway "nothing answered" codes as unreachable', () => {
    for (const status of [502, 503, 521, 530]) {
      expect(classifyAiError({ status })).toEqual({ reason: 'unreachable', upstreamStatus: status });
    }
  });

  it('treats gateway timeout codes as timeouts', () => {
    for (const status of [504, 524]) {
      expect(classifyAiError({ status }).reason).toBe('timeout');
    }
  });

  it('separates rate limits, bad credentials and oversized input', () => {
    expect(classifyAiError({ status: 429 }).reason).toBe('rate_limited');
    expect(classifyAiError({ status: 401 }).reason).toBe('rejected');
    expect(
      classifyAiError({ status: 400, message: "This model's maximum context length is 32768 tokens" }).reason,
    ).toBe('too_long');
  });

  it('keeps other provider errors generic but carries the status', () => {
    expect(classifyAiError({ status: 400, message: 'bad param' })).toEqual({
      reason: 'upstream_error',
      upstreamStatus: 400,
    });
    expect(classifyAiError(new Error('weird')).reason).toBe('upstream_error');
    expect(classifyAiError(undefined).reason).toBe('upstream_error');
  });
});

describe('AiServiceError', () => {
  it('answers an unreachable model server with 503 and a "could not be reached" message', () => {
    const err = new AiServiceError('unreachable', 502);
    expect(err.statusCode).toBe(503);
    expect(err.code).toBe('AI_UNREACHABLE');
    expect(err.message).toMatch(/could not be reached/);
  });

  it('answers a timeout with 504', () => {
    expect(new AiServiceError('timeout').statusCode).toBe(504);
  });

  it('accepts a custom message', () => {
    expect(new AiServiceError('timeout', undefined, 'Too large.').message).toBe('Too large.');
  });
});

describe('aiFailureMessage', () => {
  it('names the upstream status when known', () => {
    expect(aiFailureMessage('upstream_error', 500)).toContain('HTTP 500');
    expect(aiFailureMessage('upstream_error')).not.toContain('HTTP');
  });
});

describe('describeSummaryHttpFailure', () => {
  it('prefers the route\'s own error message', () => {
    expect(describeSummaryHttpFailure(503, 'From the route.', 'fallback')).toBe('From the route.');
  });

  it('explains a bodiless proxy 502/504 instead of the generic fallback', () => {
    expect(describeSummaryHttpFailure(502, undefined, 'fallback')).toMatch(/could not be reached/);
    expect(describeSummaryHttpFailure(504, undefined, 'fallback')).toMatch(/too long to respond/);
  });

  it('falls back for anything else', () => {
    expect(describeSummaryHttpFailure(500, undefined, 'fallback')).toBe('fallback');
  });
});

describe('readCompletion', () => {
  const completion = (message: object, finish_reason = 'stop') => ({ choices: [{ message, finish_reason }] });

  it('returns the text and whether it was cut off', () => {
    expect(readCompletion(completion({ content: ' Hi. ' }))).toEqual({ ok: true, text: 'Hi.', truncated: false });
    expect(readCompletion(completion({ content: 'Hi' }, 'length'))).toMatchObject({ ok: true, truncated: true });
  });

  it('strips a think block and keeps the answer after it', () => {
    const r = readCompletion(completion({ content: '<think>\nhmm\n</think>\n\nHeadline: X' }));
    expect(r).toMatchObject({ ok: true, text: 'Headline: X' });
  });

  it('flags a body that is not a chat completion (HTML page, error JSON)', () => {
    expect(readCompletion('<html>Bad gateway</html>')).toMatchObject({ ok: false, reason: 'bad_response' });
    expect(readCompletion({ error: 'down' })).toMatchObject({ ok: false, reason: 'bad_response' });
    expect(readCompletion(null)).toMatchObject({ ok: false, reason: 'bad_response' });
    expect(readCompletion({ choices: [] })).toMatchObject({ ok: false, reason: 'bad_response' });
  });

  it('flags a model that only thought, in the content or the reasoning field', () => {
    expect(readCompletion(completion({ content: '<think>long thoughts', }, 'length'))).toMatchObject({
      ok: false,
      reason: 'thinking_only',
      detail: { finishReason: 'length' },
    });
    expect(readCompletion(completion({ content: null, reasoning_content: 'thoughts' }, 'length'))).toMatchObject({
      ok: false,
      reason: 'thinking_only',
    });
  });

  it('flags a genuinely empty answer', () => {
    expect(readCompletion(completion({ content: '' }))).toMatchObject({
      ok: false,
      reason: 'empty',
      detail: { finishReason: 'stop', contentChars: 0 },
    });
  });
});

describe('failure details carry the model output for the log', () => {
  it('includes what the model wrote when it only thought', () => {
    const r = readCompletion({ choices: [{ message: { content: '<think>stuck on section 3' }, finish_reason: 'length' }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.detail.content).toContain('stuck on section 3');
  });

  it('includes the body when it is not a completion', () => {
    const r = readCompletion('<html>502 Bad Gateway</html>');
    if (!r.ok) expect(r.detail.body).toContain('502 Bad Gateway');
  });
});

describe('clipForLog', () => {
  it('keeps short output whole', () => {
    expect(clipForLog('short')).toBe('short');
    expect(clipForLog(null)).toBe('');
  });

  it('keeps the start and end of long output', () => {
    const text = `START${'x'.repeat(5000)}END`;
    const clipped = clipForLog(text, 100);
    expect(clipped.startsWith('START')).toBe(true);
    expect(clipped.endsWith('END')).toBe(true);
    expect(clipped).toContain('chars omitted');
  });
});

describe('describeUsage', () => {
  it('reads prompt, completion and reasoning token counts', () => {
    expect(
      describeUsage({
        usage: { prompt_tokens: 30000, completion_tokens: 1400, completion_tokens_details: { reasoning_tokens: 1380 } },
      }),
    ).toEqual({ promptTokens: 30000, completionTokens: 1400, reasoningTokens: 1380 });
  });

  it('is undefined when the response has no usage', () => {
    expect(describeUsage({})).toBeUndefined();
    expect(describeUsage(null)).toBeUndefined();
  });

  it('is attached to a thinking-only failure', () => {
    const r = readCompletion({
      choices: [{ message: { content: '', reasoning_content: 'hmm' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 12, completion_tokens: 1400 },
    });
    if (!r.ok) expect(r.detail.usage).toMatchObject({ promptTokens: 12, completionTokens: 1400 });
  });
});
