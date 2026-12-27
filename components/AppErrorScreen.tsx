import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useActionButtonColors } from '@/hooks/use-tint-contrast';

/** Shown in place of the whole app when rendering fails. It sits outside the app's providers. */
export function AppErrorScreen({ onRetry }: { onRetry: () => void }) {
  const { actionButtonBackground, actionButtonText } = useActionButtonColors();

  return (
    <ThemedView style={styles.container}>
      <ThemedText type="subtitle">Something went wrong</ThemedText>
      <ThemedText style={styles.message}>MyGmail ran into a problem.</ThemedText>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: actionButtonBackground }]}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <ThemedText style={[styles.buttonText, { color: actionButtonText }]}>Try again</ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  message: {
    textAlign: 'center',
    marginVertical: 16,
  },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  buttonText: {
    fontWeight: '600',
  },
});
