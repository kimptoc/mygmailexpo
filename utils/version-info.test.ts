import { formatAppVersion, formatBundleDate } from './version-info';

describe('formatAppVersion', () => {
  it('shows the version with its build number', () => {
    expect(formatAppVersion('1.0.0', '12')).toBe('1.0.0 (12)');
  });

  it('leaves out a missing build number', () => {
    expect(formatAppVersion('1.0.0', null)).toBe('1.0.0');
  });

  it('is null on the website, where no app is installed', () => {
    expect(formatAppVersion(null, null)).toBeNull();
  });
});

describe('formatBundleDate', () => {
  it('formats a valid date', () => {
    expect(formatBundleDate('2026-12-27T12:00:00.000Z')).toContain('2026');
  });

  it('is Unknown when the date is missing or invalid', () => {
    expect(formatBundleDate(undefined)).toBe('Unknown');
    expect(formatBundleDate('not a date')).toBe('Unknown');
  });
});
