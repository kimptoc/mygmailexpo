const LAST_RELOAD_KEY = '@last_update_reload';
const REOPEN_SCREEN_KEY = '@reopen_screen';
const MIN_RELOAD_INTERVAL_MS = 60_000;
const CHECK_TIMEOUT_MS = 10_000;

/**
 * True when the code for a screen could not be downloaded. The website fetches some screens only
 * when they are first opened, and Expo throws this error if that fails. Apps never do this.
 */
export function isScreenLoadError(error: unknown): error is Error & { request?: string } {
  return error instanceof Error && error.name === 'AsyncRequireError';
}

/**
 * Deploying the website removes the previous version's files, so a missing file means that this
 * page is from an older version. Any other failure, such as being offline, isn't an update.
 */
export async function isFileGone(url: string | undefined): Promise<boolean> {
  if (!url) return false;
  try {
    const response = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });
    return response.status === 404;
  } catch {
    return false;
  }
}

/** Allows one automatic reload a minute, so a file that stays missing can't reload the page forever. */
export function claimAutoReload(): boolean {
  try {
    const now = Date.now();
    const lastReload = Number(sessionStorage.getItem(LAST_RELOAD_KEY));
    if (now - lastReload < MIN_RELOAD_INTERVAL_MS) return false;
    sessionStorage.setItem(LAST_RELOAD_KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/** The address of a screen, for example `/email/1?subject=Hi` from its path, segments and parameters. */
export function buildScreenUrl(
  pathname: string,
  segments: readonly string[],
  params: Record<string, string | string[] | undefined>
): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    // Already part of the path.
    if (value === undefined || segments.includes(`[${name}]`)) continue;
    for (const item of [value].flat()) query.append(name, item);
  }
  const queryText = query.toString();
  return queryText ? `${pathname}?${queryText}` : pathname;
}

/**
 * Reloads the website and asks it to open a screen once the user is signed in. Loading the screen's
 * own address isn't enough, because the router goes to the home screen while the session is checked.
 */
export function reloadIntoScreen(screenUrl: string) {
  try {
    sessionStorage.setItem(REOPEN_SCREEN_KEY, screenUrl);
  } catch {
    // Without storage the reload ends on the home screen.
  }
  // Replaces the old page, so Back can't return to it.
  window.location.replace('/');
}

/** Returns the screen to open after a reload, once. */
export function takeScreenToReopen(): string | null {
  try {
    const screenUrl = sessionStorage.getItem(REOPEN_SCREEN_KEY);
    sessionStorage.removeItem(REOPEN_SCREEN_KEY);
    return screenUrl === '/' ? null : screenUrl;
  } catch {
    return null;
  }
}
