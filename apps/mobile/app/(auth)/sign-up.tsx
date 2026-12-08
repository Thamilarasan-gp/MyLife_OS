import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, signUpSchema, type AuthTokensResponse } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function SignUpScreen() {
  const router = useRouter();
  const setSession = useSessionStore((s) => s.setSession);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const handleSignUp = async () => {
    setError(null);
    const parsed = signUpSchema.safeParse({
      fullName,
      email,
      password,
      ianaTimezone: detectedTz,
      currency: 'INR',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please check your input');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthTokensResponse>('/auth/signup', {
        method: 'POST',
        body: parsed.data,
        auth: false,
      });
      await setSession(res);
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: parsed.data.email, purpose: 'VERIFY_EMAIL' },
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to create account');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Create your MyLife OS</Text>
        <Text style={styles.subtitle}>Timezone detected: {detectedTz}</Text>

        <Card style={styles.card}>
          <TextField
            label="Full Name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Arjun Kumar"
            testID="signup-name"
          />
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            testID="signup-email"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            isPassword
            helperText="At least 8 chars with uppercase, lowercase, and a number."
            placeholder="Create a strong password"
            testID="signup-password"
          />

          {error ? (
            <Text style={styles.error} testID="signup-error">
              {error}
            </Text>
          ) : null}

          <Button
            title="Create Account"
            onPress={() => void handleSignUp()}
            loading={loading}
            testID="signup-submit"
          />
        </Card>

        <Button
          title="Already have an account? Log In"
          variant="ghost"
          onPress={() => router.replace('/(auth)/sign-in')}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 16 },
  title: { fontSize: 26, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary },
  card: { gap: 14 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
