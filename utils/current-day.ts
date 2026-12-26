export function startOfDay(timestamp: number): number {
  return new Date(timestamp).setHours(0, 0, 0, 0);
}

// Uses calendar arithmetic rather than adding 24 hours, because days are 23 or
// 25 hours long when the clocks change.
export function msUntilNextDay(timestamp: number): number {
  return new Date(timestamp).setHours(24, 0, 0, 0) - timestamp;
}
