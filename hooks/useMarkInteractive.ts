import { useObserve } from 'expo-observe';
import { useEffect, useRef } from 'react';

/**
 * Tells Expo Observe that the current screen can be used, the first time `isReady` is true.
 * Call it inside a screen, because the time is recorded against the screen it runs in.
 */
export function useMarkInteractive(isReady: boolean) {
  const { markInteractive } = useObserve();
  const hasMarkedRef = useRef(false);

  useEffect(() => {
    if (!isReady || hasMarkedRef.current) return;
    hasMarkedRef.current = true;
    markInteractive();
  }, [isReady, markInteractive]);
}
