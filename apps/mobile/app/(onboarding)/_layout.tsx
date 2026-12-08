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
        contentStyle: { backgroundColor: THEME_TOKENS.colors.canvas },
      }}
    >
      <Stack.Screen name="profile" options={{ title: 'Step 1 of 5 • Profile' }} />
      <Stack.Screen name="routine" options={{ title: 'Step 2 of 5 • Daily Routine' }} />
      <Stack.Screen name="priorities" options={{ title: 'Step 3 of 5 • Priorities & Goals' }} />
      <Stack.Screen name="integrations" options={{ title: 'Step 4 of 5 • Permissions' }} />
      <Stack.Screen name="privacy" options={{ title: 'Step 5 of 5 • Privacy & AI' }} />
    </Stack>
  );
}
