import type { ObserveErrorBoundaryFallbackProps } from 'expo-observe';
import React from 'react';
import { Platform } from 'react-native';

import { ErrorMessage } from '@/components/ErrorMessage';
import { ScreenLoadError } from '@/components/ScreenLoadError';
import { APP_NAME } from '@/constants/app';
import { isScreenLoadError } from '@/utils/website-update';

/** Shown in place of the whole app when rendering fails. It sits outside the app's providers. */
export function AppErrorScreen({ error, resetError }: ObserveErrorBoundaryFallbackProps) {
  if (Platform.OS === 'web' && isScreenLoadError(error)) {
    return <ScreenLoadError fileUrl={error.request} />;
  }

  return (
    <ErrorMessage
      title="Something went wrong"
      message={`${APP_NAME} ran into a problem.`}
      onRetry={resetError}
    />
  );
}
