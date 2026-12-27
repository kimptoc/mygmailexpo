import { setStatusBarStyle } from 'expo-status-bar';
import { AppState, Platform } from 'react-native';

/**
 * Sends the status bar style to iOS again each time the app becomes active.
 *
 * React Native only sends the style when its own copy of the value changes. If iOS ends up with a
 * different style, the text stays white on white (or black on black) until the app restarts.
 *
 * Returns a function that stops the syncing.
 */
export function startStatusBarSync(): () => void {
  if (Platform.OS !== 'ios') return () => {};

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') setStatusBarStyle('auto');
  });
  return () => subscription.remove();
}
