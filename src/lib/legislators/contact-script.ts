import type { CommitteeChair } from '@/db/queries/committee-chairs';

/** The greeting line placeholder used by the shared (un-personalized) script. */
export const NEUTRAL_GREETING = 'Dear Chair,';

/** The same, for conferees and introducers, most of whom chair nothing. */
export const LEGISLATOR_GREETING = 'Dear Legislator,';

/** Placeholder the user fills in with their own name before sending. */
export const NAME_PLACEHOLDER = '<your-name>';

/**
 * The measure phrase for a bill: "HB1572, Relating to Aquaculture," when a title
 * is present, otherwise just the number. Null-safe (never prints "null").
 * Capitol titles end in a period ("RELATING TO FOOD.") — it's dropped so the
 * title can sit mid-sentence. Spoken scripts pass `trailingComma: false`.
 */
export function measurePhrase(
  billNumber: string,
  billTitle: string | null,
  { trailingComma = true }: { trailingComma?: boolean } = {},
): string {
  const title = billTitle?.trim().replace(/\.+$/, '');
  if (!title) return billNumber;
  return trailingComma ? `${billNumber}, ${title},` : `${billNumber}, ${title}`;
}

/**
 * A committee as it reads mid-sentence: "the Committee on Health" stays as is,
 * but a bare stored name ("Health") becomes "the Health committee" rather than
 * "the Health". `fallback` is used when no committee is known.
 */
export function committeePhrase(committeeName?: string | null, fallback = 'the committee'): string {
  const name = committeeName?.trim();
  if (!name) return fallback;
  return /committee/i.test(name) ? `the ${name}` : `the ${name} committee`;
}

function scriptBody(input: {
  greeting: string;
  billNumber: string;
  billTitle: string | null;
  userName?: string;
  /** The committee the bill is currently awaiting a hearing before. */
  committeeName?: string;
}): string {
  const { greeting, billNumber, billTitle, userName, committeeName } = input;
  const measure = measurePhrase(billNumber, billTitle);
  const before = committeePhrase(committeeName);

  return [
    greeting,
    ``,
    `I am writing to respectfully request a hearing for ${measure} before ${before}.`,
    ``,
    `This measure is currently awaiting a hearing, and scheduling one would give the public an opportunity to weigh in and let the process move forward.`,
    ``,
    `Thank you for your time and consideration.`,
    ``,
    `Mahalo nui loa,`,
    `${userName ?? NAME_PLACEHOLDER}`,
  ].join('\n');
}

function subjectLine(billNumber: string): string {
  return `Hearing request for ${billNumber}`;
}

/**
 * Builds a short, polite hearing-request message to a committee chair/vice-chair.
 * Pure — no DB, no LLM, no network. `subject` feeds a mailto link.
 */
export function buildContactScript(input: {
  billNumber: string;
  billTitle: string | null;
  chair: CommitteeChair;
  userName?: string;
}): { subject: string; body: string } {
  const { billNumber, billTitle, chair, userName } = input;
  return {
    subject: subjectLine(billNumber),
    body: scriptBody({
      greeting: `Dear ${chair.legislatorName},`,
      billNumber,
      billTitle,
      userName,
      committeeName: chair.committeeName,
    }),
  };
}

/**
 * The ONE shared, editable script for a bill — greeting is neutral (`Dear Chair,`)
 * so the user edits a single message and sends it to any committee chair.
 * Personalize per-recipient at send time with {@link personalizeScript}.
 */
export function buildBaseScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
  /** The committee the bill is currently awaiting a hearing before. */
  committeeName?: string;
}): { subject: string; body: string } {
  const { billNumber, billTitle, userName, committeeName } = input;
  return {
    subject: subjectLine(billNumber),
    body: scriptBody({
      greeting: NEUTRAL_GREETING,
      billNumber,
      billTitle,
      userName,
      committeeName,
    }),
  };
}

/**
 * A short spoken phone script — what to say when calling a committee office to
 * ask for a hearing. First-person, no greeting/signature. Pure.
 */
export function buildCallScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
  /** The committee the bill is currently awaiting a hearing before. */
  committeeName?: string;
}): string {
  const { billNumber, billTitle, userName, committeeName } = input;
  const measure = measurePhrase(billNumber, billTitle, { trailingComma: false });
  const before = committeePhrase(committeeName, 'this committee');

  return [
    `Hi, my name is ${userName ?? NAME_PLACEHOLDER} and I'm a Hawaii resident.`,
    ``,
    `I'm calling to respectfully ask ${before} to schedule a hearing for ${measure}.`,
    ``,
    `This measure is awaiting a hearing, and scheduling one would let the public weigh in. Thank you for your time.`,
  ].join('\n');
}

/**
 * The ONE shared, editable script for a bill in CONFERENCE. Conferees are the
 * appointed negotiators, so the ask is to reach agreement and keep the measure
 * intact — not to schedule a hearing. Neutral greeting; personalize per-recipient
 * at send time with {@link personalizeScript}.
 */
export function buildConferenceBaseScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
}): { subject: string; body: string } {
  const { billNumber, billTitle, userName } = input;
  const measure = measurePhrase(billNumber, billTitle);
  return {
    subject: `Please support ${billNumber} in conference`,
    body: [
      LEGISLATOR_GREETING,
      ``,
      `I am writing as a Hawaii resident to respectfully urge the conference committee to reach agreement on ${measure} and advance a strong final version.`,
      ``,
      `This measure has passed both chambers, and it would be a real loss for it to die in conference over unresolved differences. I hope you will work with your fellow conferees to find a compromise that keeps it moving.`,
      ``,
      `Thank you for your time and consideration.`,
      ``,
      `Mahalo nui loa,`,
      `${userName ?? NAME_PLACEHOLDER}`,
    ].join('\n'),
  };
}

/**
 * Spoken phone script for a bill in conference — asks a conferee's office to
 * support reaching agreement. First-person, no greeting/signature. Pure.
 */
export function buildConferenceCallScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
}): string {
  const { billNumber, billTitle, userName } = input;
  const measure = measurePhrase(billNumber, billTitle, { trailingComma: false });
  return [
    `Hi, my name is ${userName ?? NAME_PLACEHOLDER} and I'm a Hawaii resident.`,
    ``,
    `I'm calling to respectfully ask the conferee to help reach agreement on ${measure} in conference.`,
    ``,
    `This measure has passed both chambers, and I'd hate to see it die over unresolved differences. Thank you for your time.`,
  ].join('\n');
}

/**
 * The ONE shared, editable script asking a legislator to vote to OVERRIDE the
 * Governor's final veto (two-thirds of each chamber). Neutral greeting;
 * personalize per-recipient at send time with {@link personalizeScript}.
 */
export function buildOverrideBaseScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
}): { subject: string; body: string } {
  const { billNumber, billTitle, userName } = input;
  const measure = measurePhrase(billNumber, billTitle);
  return {
    subject: `Please vote to override the veto of ${billNumber}`,
    body: [
      LEGISLATOR_GREETING,
      ``,
      `I am writing as a Hawaii resident to respectfully urge you to support a veto override of ${measure} which the Governor has vetoed.`,
      ``,
      `This measure passed both chambers of the Legislature, and I believe it deserves to become law. Please vote to override the veto and encourage your colleagues to do the same.`,
      ``,
      `Thank you for your time and consideration.`,
      ``,
      `Mahalo nui loa,`,
      `${userName ?? NAME_PLACEHOLDER}`,
    ].join('\n'),
  };
}

/**
 * Spoken phone script asking a legislator's office to support a veto override.
 * First-person, no greeting/signature. Pure.
 */
export function buildOverrideCallScript(input: {
  billNumber: string;
  billTitle: string | null;
  userName?: string;
}): string {
  const { billNumber, billTitle, userName } = input;
  const measure = measurePhrase(billNumber, billTitle, { trailingComma: false });
  return [
    `Hi, my name is ${userName ?? NAME_PLACEHOLDER} and I'm a Hawaii resident.`,
    ``,
    `I'm calling to respectfully ask the legislator to vote to override the Governor's veto of ${measure}.`,
    ``,
    `This measure passed both chambers, and I'd like to see it become law. Thank you for your time.`,
  ].join('\n');
}

/**
 * Swaps the leading greeting line of a shared script for one addressed to a
 * specific recipient (`Dear <name>,`). Only the first line is replaced, so the
 * user's edits to the rest of the body are preserved. If the body doesn't
 * start with a `Dear …` line, the personalized greeting is prepended. Accepts
 * any recipient exposing a display name (committee chair or conferee).
 */
export function personalizeScript(body: string, recipient: { legislatorName: string }): string {
  const greeting = `Dear ${recipient.legislatorName},`;
  const lines = body.split('\n');
  if (lines.length > 0 && /^\s*Dear\b.*$/.test(lines[0])) {
    lines[0] = greeting;
    return lines.join('\n');
  }
  return `${greeting}\n\n${body}`;
}
