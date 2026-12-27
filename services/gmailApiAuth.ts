export const SESSION_EXPIRED_MESSAGE = 'Session expired. Please sign in again.';

export class GmailApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Label changes report per-email failures in their result instead of throwing. */
export function throwIfAnyFailed({ failed }: { failed: { error: string; status: number }[] }) {
  if (failed.length > 0) throw new GmailApiError(failed[0].status, failed[0].error);
}

export const withAuthRetryFactory = (
  ensureToken: () => Promise<string>,
  refreshAccessToken: () => Promise<string | null>
) => {
  return async <T>(fn: (token: string) => Promise<T>): Promise<T> => {
    const token = await ensureToken();
    try {
      return await fn(token);
    } catch (error) {
      if (error instanceof GmailApiError && error.status === 401) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          return await fn(refreshed);
        }
        throw new Error(SESSION_EXPIRED_MESSAGE);
      }
      throw error;
    }
  };
};
