/**
 * Opens the Settings dialog from anywhere in the app. The dialog lives in the
 * header's user menu, which listens for this event; callers (e.g. the "Turn on
 * AI summaries" link in a bill's "What this bill does") just dispatch it.
 */
export const OPEN_SETTINGS_EVENT = 'foodplus:open-settings';

export interface OpenSettingsDetail {
  tab: 'preferences' | 'profile';
  /** Section to scroll to and focus once the dialog is open. */
  focus?: 'ai';
}

export function requestOpenSettings(detail: OpenSettingsDetail): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OpenSettingsDetail>(OPEN_SETTINGS_EVENT, { detail }));
}
