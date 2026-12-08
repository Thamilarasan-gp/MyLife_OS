import React from 'react';
import { Stack } from 'expo-router';
import { THEME_TOKENS } from '@mylife/shared';

export default function AuthLayout() {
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
      <Stack.Screen name="welcome" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ title: 'Log In' }} />
      <Stack.Screen name="sign-up" options={{ title: 'Create Account' }} />
      <Stack.Screen name="forgot-password" options={{ title: 'Reset Password' }} />
      <Stack.Screen name="verify-otp" options={{ title: 'Verification' }} />
    </Stack>
  );
}
