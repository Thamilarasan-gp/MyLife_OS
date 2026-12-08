import React from 'react';
import { Stack } from 'expo-router';
import { THEME_TOKENS } from '@mylife/shared';

export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: THEME_TOKENS.colors.canvas },
        headerShadowVisible: false,
        headerTintColor: THEME_TOKENS.colors.inkPrimary,
        headerTitleStyle: { fontWeight: '700', fontSize: 16 },
        contentStyle: { backgroundColor: THEME_TOKENS.colors.canvas },
      }}
    >
      <Stack.Screen name="profile" options={{ title: 'Profile Setup' }} />
      <Stack.Screen name="routine" options={{ title: 'Daily Routine' }} />
      <Stack.Screen name="priorities" options={{ title: 'Priorities & Goals' }} />
      <Stack.Screen name="integrations" options={{ title: 'Connections' }} />
      <Stack.Screen name="privacy" options={{ title: 'Privacy & AI' }} />
    </Stack>
  );
}
