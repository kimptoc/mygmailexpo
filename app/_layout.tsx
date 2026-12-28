import { Observe, ObserveRoot } from 'expo-observe';
import { DarkTheme, DefaultTheme, type Href, router, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, StyleSheet, View, Text } from 'react-native';
import 'react-native-reanimated';
import { useFonts } from 'expo-font';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React, { useEffect } from 'react';

import { AppErrorScreen } from '@/components/AppErrorScreen';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { startStatusBarSync } from '@/utils/status-bar-sync';
import { takeScreenToReopen } from '@/utils/website-update';

// Every call replaces the whole configuration, so keep all options in this one.
Observe.configure({
  integrations: {
    'expo-router': {
      // These hold email subjects, label names and Gmail ids, which must not leave the device.
      // Add any new route or query parameter that carries email data.
      filteredParams: ['subject', 'name', 'id', 'folderId'],
    },
  },
});

export const unstable_settings = {
  anchor: '(tabs)',
};

function AppContent() {
  const { authState } = useAuth();
  const colorScheme = useColorScheme();
  const [fontsLoaded, fontError] = useFonts({
    ...MaterialIcons.font,
  });

  console.log('AppContent state:', {
    authStatus: authState.status,
    fontsLoaded,
    fontError: fontError?.message || null,
  });

  const isAppReady = authState.status === 'authenticated' && fontsLoaded;

  useEffect(() => {
    if (Platform.OS !== 'web' || !isAppReady) return;
    const screenUrl = takeScreenToReopen();
    if (screenUrl) router.push(screenUrl as Href);
  }, [isAppReady]);

  // Show loading screen while checking auth or loading fonts
  if (authState.status === 'loading' || !fontsLoaded) {
    return (
      <View style={[styles.loadingContainer, colorScheme === 'dark' ? styles.darkBg : styles.lightBg]}>
        <ActivityIndicator size="large" color={colorScheme === 'dark' ? '#fff' : '#0a7ea4'} />
        <Text style={{ marginTop: 20, color: colorScheme === 'dark' ? '#fff' : '#000' }}>
          Auth: {authState.status} | Fonts: {fontsLoaded ? 'loaded' : 'loading'}
          {fontError ? ` | Error: ${fontError.message}` : ''}
        </Text>
      </View>
    );
  }

  // Show different stack depending on authentication status
  if (authState.status !== 'authenticated') {
    return (
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="info" options={{ headerShown: true, title: 'Info' }} />
      </Stack>
    );
  }

  // Show stack navigator when authenticated
  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="email/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="folder/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="folders" options={{ headerShown: false }} />
      <Stack.Screen name="modal" options={{ presentation: 'modal' }} />
      <Stack.Screen name="info" options={{ headerShown: true, title: 'Info' }} />
    </Stack>
  );
}

function RootLayout() {
  console.log('RootLayout rendering...');
  const colorScheme = useColorScheme();

  useEffect(() => startStatusBarSync(), []);

  return (
    <AuthProvider>
      <ToastProvider>
        <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
          <AppContent />
          <StatusBar style="auto" />
        </ThemeProvider>
      </ToastProvider>
    </AuthProvider>
  );
}

export default function ObservedRootLayout() {
  return (
    <ObserveRoot errorBoundaryFallback={(props) => <AppErrorScreen {...props} />}>
      <RootLayout />
    </ObserveRoot>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lightBg: {
    backgroundColor: '#fff',
  },
  darkBg: {
    backgroundColor: '#151718',
  },
});