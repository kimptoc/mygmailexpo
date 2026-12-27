import { Observe } from 'expo-observe';

/** What the app was doing when it failed. Fixed wording, so no email data can end up in a report. */
export type FailedAction =
  | 'Load emails'
  | 'Load more emails'
  | 'Load folder'
  | 'Load email'
  | 'Load labels'
  | 'Archive or remove label'
  | 'Move email'
  | 'Add label'
  | 'Change star'
  | 'Change unread'
  | 'Change label'
  | 'Undo'
  | 'Send email'
  | 'Sign in'
  | 'Get access token'
  | 'Refresh access token';

function getStatus(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const { status, code } = error as { status?: unknown; code?: unknown };
  // Gmail failures carry an HTTP status, and Google sign-in failures a short code.
  const value = status ?? code;
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' && /^[A-Za-z0-9_]{1,40}$/.test(value) ? value : null;
}

/**
 * Reports a failure that the app recovered from. Sends only the action and status code, never the
 * original error, whose message can quote email data.
 */
export function reportFailure(action: FailedAction, error: unknown) {
  const status = getStatus(error);
  Observe.reportError(new Error(status ? `${action} failed (${status})` : `${action} failed`));
}
