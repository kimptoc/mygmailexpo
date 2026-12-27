import { Observe } from 'expo-observe';

/** What the app was doing when it failed. Fixed wording, so no email data can end up in a report. */
export type FailedAction =
  | 'Load emails'
  | 'Load more emails'
  | 'Search emails'
  | 'Load folder'
  | 'Load email'
  | 'Load labels'
  | 'Archive or remove label'
  | 'Move email'
  | 'Add label'
  | 'Create label'
  | 'Change star'
  | 'Change unread'
  | 'Change label'
  | 'Undo'
  | 'Send email'
  | 'Sign in'
  | 'Get access token'
  | 'Refresh access token';

// Codes that the Google sign-in library rejects with. It also uses short numeric codes.
const SIGN_IN_CODES = new Set([
  'ASYNC_OP_IN_PROGRESS',
  'IN_PROGRESS',
  'NULL_PRESENTER',
  'PLAY_SERVICES_NOT_AVAILABLE',
  'SIGN_IN_CANCELLED',
  'SIGN_IN_ERROR',
  'SIGN_IN_REQUIRED',
  'configure',
  'getTokens',
]);

/** Returns only values known to be safe, since anything else could be a label name or Gmail id. */
function getStatus(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const { status, code } = error as { status?: unknown; code?: unknown };
  if (typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599) {
    return String(status);
  }
  const codeText = typeof code === 'number' ? String(code) : code;
  if (typeof codeText !== 'string') return null;
  return SIGN_IN_CODES.has(codeText) || /^-?\d{1,5}$/.test(codeText) ? codeText : null;
}

/**
 * Reports a failure that the app recovered from. Sends only the action and status code, never the
 * original error, whose message can quote email data.
 */
export function reportFailure(action: FailedAction, error: unknown) {
  const status = getStatus(error);
  Observe.reportError(new Error(status ? `${action} failed (${status})` : `${action} failed`));
}
