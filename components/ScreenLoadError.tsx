import { useGlobalSearchParams, usePathname, useSegments } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';

import { ErrorMessage, errorScreenStyles } from '@/components/ErrorMessage';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { buildScreenUrl, claimAutoReload, isFileGone, reloadIntoScreen } from '@/utils/website-update';

/**
 * Shown on the website when a screen's code can't be downloaded. If that is because the website was
 * updated while this page was open, it reloads into the new version and reopens the screen.
 */
export function ScreenLoadError({ fileUrl }: { fileUrl: string | undefined }) {
  const [status, setStatus] = useState<'checking' | 'updating' | 'failed'>('checking');
  const spinnerColor = useThemeColor({}, 'text');
  const pathname = usePathname();
  const segments = useSegments();
  const params = useGlobalSearchParams();
  // Only the first render has the screen being opened. The router then resets to the home screen,
  // because this error replaced its navigators.
  const [screenUrl] = useState(() => buildScreenUrl(pathname, segments, params));

  useEffect(() => {
    let isCurrent = true;
    isFileGone(fileUrl).then((isGone) => {
      if (isCurrent) setStatus(isGone && claimAutoReload() ? 'updating' : 'failed');
    });
    return () => {
      isCurrent = false;
    };
  }, [fileUrl]);

  useEffect(() => {
    if (status === 'updating') reloadIntoScreen(screenUrl);
  }, [status, screenUrl]);

  if (status === 'failed') {
    return (
      <ErrorMessage
        title="This page didn't load"
        message="Check your connection, then try again."
        onRetry={() => reloadIntoScreen(screenUrl)}
      />
    );
  }

  return (
    <ThemedView style={errorScreenStyles.container}>
      <ActivityIndicator size="large" color={spinnerColor} />
      {status === 'updating' && (
        <ThemedText style={errorScreenStyles.message}>Updating to the latest version…</ThemedText>
      )}
    </ThemedView>
  );
}
