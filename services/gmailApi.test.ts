import { matchesEmailSearch } from '@/utils/email-filter';
import { base64UrlEncode } from '@/utils/emailEncoder';
import { GmailApiService } from './gmailApi';
import { withAuthRetryFactory, GmailApiError } from './gmailApiAuth';
import { fetchWithBackoff } from './fetchWithBackoff';

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    getAccessToken: jest.fn(),
    refreshAccessToken: jest.fn(),
  }),
}));

jest.mock('./fetchWithBackoff', () => ({
  fetchWithBackoff: jest.fn(),
}));

describe('withAuthRetryFactory', () => {
  it('retries once on 401 and succeeds with refreshed token', async () => {
    const ensureToken = jest.fn().mockResolvedValue('token-1');
    const refreshAccessToken = jest.fn().mockResolvedValue('token-2');

    const fn = jest
      .fn()
      .mockRejectedValueOnce(new GmailApiError(401, 'unauthorized'))
      .mockResolvedValueOnce('ok');

    const withAuthRetry = withAuthRetryFactory(ensureToken, refreshAccessToken);
    const result = await withAuthRetry(fn);

    expect(result).toBe('ok');
    expect(fn).toHaveBeenNthCalledWith(1, 'token-1');
    expect(fn).toHaveBeenNthCalledWith(2, 'token-2');
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
  });

  it('throws session expired when refresh fails', async () => {
    const ensureToken = jest.fn().mockResolvedValue('token-1');
    const refreshAccessToken = jest.fn().mockResolvedValue(null);
    const fn = jest.fn().mockRejectedValue(new GmailApiError(401, 'unauthorized'));

    const withAuthRetry = withAuthRetryFactory(ensureToken, refreshAccessToken);

    await expect(withAuthRetry(fn)).rejects.toThrow('Session expired. Please sign in again.');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('propagates non-401 errors without retry', async () => {
    const ensureToken = jest.fn().mockResolvedValue('token-1');
    const refreshAccessToken = jest.fn();
    const error = new GmailApiError(500, 'server');
    const fn = jest.fn().mockRejectedValue(error);

    const withAuthRetry = withAuthRetryFactory(ensureToken, refreshAccessToken);

    await expect(withAuthRetry(fn)).rejects.toBe(error);
    expect(refreshAccessToken).not.toHaveBeenCalled();
  });
});

describe('GmailApiService sendEmail', () => {
  const fetchWithBackoffMock = fetchWithBackoff as jest.MockedFunction<typeof fetchWithBackoff>;

  beforeEach(() => {
    fetchWithBackoffMock.mockReset();
  });

  it('posts base64url raw message via fetchWithBackoff', async () => {
    const raw = base64UrlEncode('From: me@example.com\r\nTo: you@example.com\r\nSubject: Hi\r\n\r\nBody');

    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);

    fetchWithBackoffMock.mockResolvedValue({ ok: true, status: 200 } as Response);

    await GmailApiService.getInstance().sendEmail('token-123', raw);

    expect(fetchWithBackoffMock).toHaveBeenCalledTimes(1);
    expect(fetchWithBackoffMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/gmail/v1/users/me/messages/send',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer token-123',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw }),
      }
    );
  });
});

describe('GmailApiService batch progress', () => {
  const fetchWithBackoffMock = fetchWithBackoff as jest.MockedFunction<typeof fetchWithBackoff>;

  beforeEach(() => {
    fetchWithBackoffMock.mockReset();
  });

  it('reports progress for each processed email', async () => {
    fetchWithBackoffMock
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response);

    const progressEvents: Array<{ processed: number; total: number; succeeded: number; failed: number }> = [];

    const result = await GmailApiService.getInstance().removeLabelFromEmails(
      'token-123',
      ['email-1', 'email-2', 'email-3'],
      'INBOX',
      (progress) => progressEvents.push(progress)
    );

    expect(result.succeeded).toHaveLength(3);
    expect(result.failed).toHaveLength(0);
    expect(progressEvents).toEqual([
      { processed: 1, total: 3, succeeded: 1, failed: 0 },
      { processed: 2, total: 3, succeeded: 2, failed: 0 },
      { processed: 3, total: 3, succeeded: 3, failed: 0 },
    ]);
  });

  it('includes failures in progress counts', async () => {
    fetchWithBackoffMock
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: jest.fn().mockResolvedValue({ error: { message: 'Bad request' } }),
      } as unknown as Response)
      .mockResolvedValueOnce({ ok: true, status: 200 } as Response);

    const progressEvents: Array<{ processed: number; total: number; succeeded: number; failed: number }> = [];

    const result = await GmailApiService.getInstance().moveEmailsToLabel(
      'token-123',
      ['email-1', 'email-2', 'email-3'],
      'TARGET',
      'INBOX',
      (progress) => progressEvents.push(progress)
    );

    expect(result.succeeded).toHaveLength(2);
    expect(result.failed).toEqual([{ id: 'email-2', error: 'Bad request', status: 400 }]);
    expect(progressEvents).toHaveLength(3);
    expect(progressEvents.every((event) => event.total === 3)).toBe(true);
    expect(progressEvents.map((event) => event.processed)).toEqual([1, 2, 3]);
    expect(progressEvents.some((event) => event.failed >= 1)).toBe(true);
    expect(progressEvents[2]).toEqual({
      processed: 3,
      total: 3,
      succeeded: 2,
      failed: 1,
    });
  });
});

describe('GmailApiService snippets', () => {
  const message = {
    id: 'm1',
    threadId: 't1',
    internalDate: '0',
    snippet: 'He&#39;s with Chris &amp; Sandra',
    payload: { headers: [] },
  };
  const originalFetch = global.fetch;

  beforeEach(() => {
    const response = { ok: true, status: 200, json: async () => message };
    global.fetch = jest.fn().mockResolvedValue(response) as any;
    (fetchWithBackoff as jest.Mock).mockResolvedValue(response);
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it.each(['getEmailMinimal', 'getEmailDetail'])('%s decodes HTML entities', async (method) => {
    const email = await (new GmailApiService() as any)[method]('token', 'm1');
    expect(email.snippet).toBe("He's with Chris & Sandra");
    expect(matchesEmailSearch(email, "he's")).toBe(true);
  });

  it('getEmailDetail lists attachments but not pictures embedded in the body', async () => {
    const image = (filename: string, id: string) => ({
      mimeType: 'image/png',
      filename,
      headers: [{ name: 'Content-ID', value: `<${id}>` }],
      body: { size: 2048, attachmentId: id },
    });
    const html = { mimeType: 'text/html', filename: '', body: { data: base64UrlEncode('<img src="cid:logo">') } };
    const payload = { headers: [], parts: [html, image('logo.png', 'logo'), image('photo.png', 'photo')] };
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: async () => ({ ...message, payload }) });

    const email = await new GmailApiService().getEmailDetail('token', 'm1');
    expect(email.attachments).toEqual([{ filename: 'photo.png', size: 2048 }]);
  });
});

describe('GmailApiService search', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ resultSizeEstimate: 0 }) });
    global.fetch = fetchMock as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  const requestedParams = () => new URL(fetchMock.mock.calls[0][0]).searchParams;

  it('searches all mail with the query as typed, and continues from a page token', async () => {
    const query = 'from:bob has:attachment "R&D + ops"';
    await new GmailApiService().getEmailsByLabel('token', 'ALL', 20, 'page-2', query);
    expect(requestedParams().get('q')).toBe(query);
    expect(requestedParams().get('pageToken')).toBe('page-2');
    expect(requestedParams().has('labelIds')).toBe(false);
  });

  it.each([
    ['ALL', 'in:trash bob', 'true'],
    ['TRASH', 'bob', 'true'],
    ['TRASH', undefined, 'true'],
    ['INBOX', undefined, null],
    ['ALL', 'bob', null],
  ])('includes Trash and Spam only when asked for (%s, %s)', async (labelId, query, expected) => {
    await new GmailApiService().getEmailsByLabel('token', labelId, 20, undefined, query);
    expect(requestedParams().get('includeSpamTrash')).toBe(expected);
  });

  it('sends no query when only listing a folder', async () => {
    await new GmailApiService().getEmailsByLabel('token', 'INBOX');
    expect(requestedParams().has('q')).toBe(false);
    expect(requestedParams().get('labelIds')).toBe('INBOX');
  });

  it('changeLabels sends each email its own change', async () => {
    const fetchWithBackoffMock = fetchWithBackoff as jest.Mock;
    fetchWithBackoffMock.mockReset().mockResolvedValue({ ok: true, status: 200 });
    const result = await new GmailApiService().changeLabels('token', [
      { id: 'a', addLabelIds: ['X'], removeLabelIds: ['INBOX'] },
      { id: 'b', addLabelIds: ['X'], removeLabelIds: [] },
    ]);
    expect(result.succeeded).toEqual(['a', 'b']);
    expect(fetchWithBackoffMock.mock.calls.map(([url, init]) => [url.split('/messages/')[1], JSON.parse(init.body)])).toEqual([
      ['a/modify', { addLabelIds: ['X'], removeLabelIds: ['INBOX'] }],
      ['b/modify', { addLabelIds: ['X'], removeLabelIds: [] }],
    ]);
  });
});

describe('GmailApiService createLabel', () => {
  const originalFetch = global.fetch;
  const fetchMock = jest.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    global.fetch = fetchMock as any;
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('posts the name and returns the new label', async () => {
    const color = { backgroundColor: '#16a766', textColor: '#ffffff' };
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ id: 'Label_9', name: 'Travel', type: 'user', color }),
    });

    const label = await new GmailApiService().createLabel('token', 'Travel');

    expect(label).toEqual({ id: 'Label_9', name: 'Travel', type: 'user', ...color });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toMatch(/\/users\/me\/labels$/);
    expect(options.method).toBe('POST');
    expect(options.headers).toEqual({ Authorization: 'Bearer token', 'Content-Type': 'application/json' });
    expect(JSON.parse(options.body)).toEqual({ name: 'Travel' });
  });

  it.each([409, 503])('throws a GmailApiError without retrying on %s', async (status) => {
    fetchMock.mockResolvedValue({ ok: false, status, json: async () => ({ error: { message: 'Refused' } }) });

    const error = await new GmailApiService().createLabel('token', 'Travel').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GmailApiError);
    expect(error).toMatchObject({ status, message: 'Refused' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
