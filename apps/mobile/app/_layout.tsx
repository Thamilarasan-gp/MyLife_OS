import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { THEME_TOKENS } from '@mylife/shared';
import { OfflineBanner } from '../src/design-system';
import { apiRequest } from '../src/services/apiClient';
import { useSessionStore, type SessionUser } from '../src/stores/sessionStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

function AuthAndOnboardingGate() {
  const { accessToken, user, isHydrated, hydrate, setUser, clearSession } = useSessionStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (!isHydrated || !accessToken || user) {
      return;
    }
    apiRequest<{ user: SessionUser }>('/me')
      .then((res) => setUser(res.user))
      .catch(() => void clearSession());
  }, [isHydrated, accessToken, user, setUser, clearSession]);

  useEffect(() => {
    if (!isHydrated) return;

    const topSegment = segments[0];
    if (!accessToken) {
      if (topSegment !== '(auth)') {
        router.replace('/(auth)/welcome');
      }
      return;
    }

    if (user && !user.onboardingCompleted) {
      if (topSegment !== '(onboarding)') {
        router.replace('/(onboarding)/profile');
      }
      return;
    }

    if (user && user.onboardingCompleted && (topSegment === '(auth)' || topSegment === '(onboarding)')) {
      router.replace('/(tabs)');
    }
  }, [isHydrated, accessToken, user, segments, router]);

  if (!isHydrated || (accessToken && !user)) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={THEME_TOKENS.colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <OfflineBanner />
      <Slot />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <AuthAndOnboardingGate />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME_TOKENS.colors.canvas,
  },
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME_TOKENS.colors.canvas,
  },
});
