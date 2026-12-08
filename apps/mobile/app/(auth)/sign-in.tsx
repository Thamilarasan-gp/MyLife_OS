import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, logInSchema, type AuthTokensResponse } from '@mylife/shared';
import { BrandLogo, Button, Card, TextField } from '../../src/design-system';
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
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.headerBlock}>
          <BrandLogo size={46} />
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in to access your unified personal operating system.</Text>
        </View>

        <Card variant="elevated" style={styles.card}>
          <TextField
            label="Email Address"
            leftIcon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
          />
          <TextField
            label="Password"
            leftIcon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            isPassword
            placeholder="Enter your password"
          />

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
              <Text style={styles.error}>{error}</Text>
            </View>
          ) : null}

          <Button title="Log In" onPress={() => void handleLogin()} loading={loading} />
          <Button
            title="Forgot Password?"
            variant="ghost"
            onPress={() => router.push('/(auth)/forgot-password')}
          />
        </Card>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerLabel}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

        <View style={styles.footer}>
          <Card style={styles.googleCard}>
            <View style={styles.googleRow}>
              <View style={styles.googleIconWell}>
                <Ionicons name="logo-google" size={18} color={THEME_TOKENS.colors.primary} />
              </View>
              <View style={styles.googleTextCol}>
                <Text style={styles.googleTitle}>Google Sign-In</Text>
                <Text style={styles.googleHint}>Activates once OAuth Client ID is set in .env</Text>
              </View>
            </View>
          </Card>

          <Button
            title="Create a New Account"
            variant="secondary"
            iconName="person-add-outline"
            onPress={() => router.replace('/(auth)/sign-up')}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { padding: 20, gap: 18, paddingBottom: 32 },
  headerBlock: { gap: 8 },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: THEME_TOKENS.colors.inkPrimary,
  },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  card: { gap: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME_TOKENS.colors.dangerSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
  },
  error: { flex: 1, color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dividerLine: { flex: 1, height: 1, backgroundColor: THEME_TOKENS.colors.border },
  dividerLabel: { fontSize: 11, fontWeight: '700', color: THEME_TOKENS.colors.inkMuted },
  footer: { gap: 12 },
  googleCard: { padding: 14, backgroundColor: THEME_TOKENS.colors.surfaceSubtle },
  googleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  googleIconWell: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: THEME_TOKENS.colors.surface,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleTextCol: { flex: 1, gap: 2 },
  googleTitle: { fontSize: 14, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  googleHint: { fontSize: 12, color: THEME_TOKENS.colors.inkMuted },
});
