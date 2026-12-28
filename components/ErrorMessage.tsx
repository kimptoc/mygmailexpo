import React from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useActionButtonColors } from '@/hooks/use-tint-contrast';

type ErrorMessageProps = {
  title: string;
  message: string;
  onRetry: () => void;
};

/** A full-screen error with a button to try again. */
export function ErrorMessage({ title, message, onRetry }: ErrorMessageProps) {
  const { actionButtonBackground, actionButtonText } = useActionButtonColors();

  return (
    <ThemedView style={errorScreenStyles.container}>
      <ThemedText type="subtitle">{title}</ThemedText>
      <ThemedText style={errorScreenStyles.message}>{message}</ThemedText>
      <TouchableOpacity
        style={[errorScreenStyles.button, { backgroundColor: actionButtonBackground }]}
        onPress={onRetry}
        accessibilityRole="button"
      >
        <ThemedText style={[errorScreenStyles.buttonText, { color: actionButtonText }]}>Try again</ThemedText>
      </TouchableOpacity>
    </ThemedView>
  );
}

export const errorScreenStyles = StyleSheet.create({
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
