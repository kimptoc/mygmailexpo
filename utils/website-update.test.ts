import {
  buildScreenUrl,
  claimAutoReload,
  isFileGone,
  isScreenLoadError,
  reloadIntoScreen,
  takeScreenToReopen,
} from './website-update';

const URL_OF_FILE = 'https://example.com/_expo/static/js/web/[id]-abc.js';
const originalFetch = global.fetch;
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');

function setStorage(descriptor: PropertyDescriptor) {
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, ...descriptor });
}

function setWorkingStorage() {
  const values = new Map<string, string>();
  setStorage({
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    },
  });
}

function setBlockedStorage() {
  setStorage({
    get() {
      throw new Error('blocked');
    },
  });
}

afterEach(() => {
  global.fetch = originalFetch;
  if (originalStorage) Object.defineProperty(globalThis, 'sessionStorage', originalStorage);
  else delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  jest.restoreAllMocks();
});

describe('isScreenLoadError', () => {
  it('only accepts the error for a screen that failed to download', () => {
    const loadError = new Error('Loading module failed');
    loadError.name = 'AsyncRequireError';

    expect(isScreenLoadError(loadError)).toBe(true);
    expect(isScreenLoadError(new Error('Loading module failed'))).toBe(false);
    expect(isScreenLoadError(null)).toBe(false);
  });
});

describe('isFileGone', () => {
  it.each([
    [404, true],
    [200, false],
    [503, false],
  ])('for status %i returns %s', async (status, expected) => {
    global.fetch = jest.fn().mockResolvedValue({ status });
    expect(await isFileGone(URL_OF_FILE)).toBe(expected);
  });

  it('is false when offline', async () => {
    global.fetch = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await isFileGone(URL_OF_FILE)).toBe(false);
  });

  it('does not check an unknown address', async () => {
    global.fetch = jest.fn();
    expect(await isFileGone(undefined)).toBe(false);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});

describe('claimAutoReload', () => {
  it('allows one reload a minute', () => {
    setWorkingStorage();
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);

    expect(claimAutoReload()).toBe(true);
    now.mockReturnValue(1_059_999);
    expect(claimAutoReload()).toBe(false);
    now.mockReturnValue(1_060_000);
    expect(claimAutoReload()).toBe(true);
  });

  it('refuses when storage is blocked, since a loop could not be stopped', () => {
    setBlockedStorage();
    expect(claimAutoReload()).toBe(false);
  });
});

describe('buildScreenUrl', () => {
  it('keeps query parameters and leaves out those in the path', () => {
    expect(
      buildScreenUrl('/email/1', ['email', '[id]'], { id: '1', subject: 'Q&A: 50%', folderId: 'INBOX' })
    ).toBe('/email/1?subject=Q%26A%3A+50%25&folderId=INBOX');
  });

  it('is only the path when there are no other parameters', () => {
    expect(buildScreenUrl('/folders', ['folders'], {})).toBe('/folders');
  });
});

describe('reopening a screen after a reload', () => {
  const replace = jest.fn();

  beforeEach(() => {
    replace.mockClear();
    (globalThis as { window?: unknown }).window = { location: { replace } };
  });

  afterEach(() => {
    delete (globalThis as { window?: unknown }).window;
  });

  it('gives back the screen once', () => {
    setWorkingStorage();
    reloadIntoScreen('/email/1?subject=Hi');

    expect(replace).toHaveBeenCalledWith('/');
    expect(takeScreenToReopen()).toBe('/email/1?subject=Hi');
    expect(takeScreenToReopen()).toBeNull();
  });

  it('has nothing to reopen for the home screen', () => {
    setWorkingStorage();
    reloadIntoScreen('/');
    expect(takeScreenToReopen()).toBeNull();
  });

  it('still reloads when storage is blocked', () => {
    setBlockedStorage();
    reloadIntoScreen('/email/1');

    expect(replace).toHaveBeenCalledWith('/');
    expect(takeScreenToReopen()).toBeNull();
  });
});
