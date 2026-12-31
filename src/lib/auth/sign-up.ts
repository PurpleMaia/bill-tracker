/**
 * New accounts are by invitation during the beta: an invite link still creates one,
 * by password or Google, and everyone else is pointed to the beta form at `/#beta`.
 *
 * `OPEN_SIGN_UP=true` lets anyone register again. It is for a developer's own
 * database, which has no account to send the first invite from.
 */
export function isSignUpOpen(): boolean {
  return process.env.OPEN_SIGN_UP === 'true';
}

export const SIGN_UP_CLOSED_MESSAGE = 'New accounts are by invitation during the beta. Ask for a spot from the home page.';
