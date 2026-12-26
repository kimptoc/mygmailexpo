import { msUntilNextDay, startOfDay } from './current-day';

describe('current day helpers', () => {
  it('returns local midnight for any time that day', () => {
    const midnight = new Date(2026, 11, 26).getTime();
    expect(startOfDay(midnight)).toBe(midnight);
    expect(startOfDay(new Date(2026, 11, 26, 23, 59, 59).getTime())).toBe(midnight);
  });

  it('lands exactly on the next local midnight, across a year end', () => {
    const now = new Date(2026, 11, 31, 23, 59, 30).getTime();
    expect(msUntilNextDay(now)).toBe(30_000);
    expect(now + msUntilNextDay(now)).toBe(new Date(2027, 0, 1).getTime());
  });
});
