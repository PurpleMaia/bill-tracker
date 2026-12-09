/**
 * A user's personal nickname for a bill they track (user_bill_preferences).
 * Pure validation shared by the server action and the editor.
 */
export const NICKNAME_MAX = 80;

export type NicknameResult = { ok: true; value: string | null } | { ok: false; error: string };

/** Trims and collapses whitespace. Empty or null means "remove the nickname". */
export function normalizeNickname(input: unknown): NicknameResult {
  if (input === null) return { ok: true, value: null };
  if (typeof input !== 'string') return { ok: false, error: 'Nickname must be text.' };
  const value = input.replace(/\s+/g, ' ').trim();
  if (!value) return { ok: true, value: null };
  if (value.length > NICKNAME_MAX) {
    return { ok: false, error: `Nicknames can be at most ${NICKNAME_MAX} characters.` };
  }
  return { ok: true, value };
}
