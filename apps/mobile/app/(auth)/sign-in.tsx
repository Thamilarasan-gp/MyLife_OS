import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, logInSchema, type AuthTokensResponse } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function SignInScreen() {
  const router = useRouter();
  const setSession = useSessionStore((s) => s.setSession);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    setError(null);
    const parsed = logInSchema.safeParse({
      email,
      password,
      deviceName: Platform.OS === 'ios' ? 'iPhone' : 'Android Device',
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter a valid email and password');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<AuthTokensResponse>('/auth/login', {
        method: 'POST',
        body: parsed.data,
        auth: false,
      });
      await setSession(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to sign in');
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
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to access your unified life system.</Text>

        <Card style={styles.card}>
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            isPassword
            placeholder="Enter your password"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button title="Log In" onPress={() => void handleLogin()} loading={loading} />
          <Button
            title="Forgot Password?"
            variant="ghost"
            onPress={() => router.push('/(auth)/forgot-password')}
          />
        </Card>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Google Sign-In activates once OAuth Client ID is set in .env.</Text>
          <Button
            title="Create a New Account"
            variant="secondary"
            onPress={() => router.replace('/(auth)/sign-up')}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 16 },
  title: { fontSize: 26, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary },
  card: { gap: 14 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
  footer: { gap: 10, marginTop: 8 },
  footerText: { fontSize: 12, color: THEME_TOKENS.colors.inkMuted, textAlign: 'center' },
});
