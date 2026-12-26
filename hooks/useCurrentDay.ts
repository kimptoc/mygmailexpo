import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { msUntilNextDay, startOfDay } from '@/utils/current-day';

// Local midnight of the current day, updated when the day changes. Timers don't
// run while the app is suspended, so it is also checked on return to the
// foreground.
export function useCurrentDay(): number {
  const [currentDay, setCurrentDay] = useState(() => startOfDay(Date.now()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;

    const update = () => {
      clearTimeout(timer);
      const now = Date.now();
      setCurrentDay(startOfDay(now));
      timer = setTimeout(update, msUntilNextDay(now));
    };

    update();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });

    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return currentDay;
}
