import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, signUpSchema, type AuthTokensResponse } from '@mylife/shared';
import { Badge, Button, Card, TextField } from '../../src/design-system';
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
  const hasLen = password.length >= 8;
  const hasCase = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const hasDigit = /\d/.test(password);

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
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.headerBlock}>
          <Badge label={`Timezone: ${detectedTz}`} tone="primary" iconName="globe-outline" />
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>
            Start organizing your life, career, health, and finances in minutes.
          </Text>
        </View>

        <Card variant="elevated" style={styles.card}>
          <TextField
            label="Full Name"
            leftIcon="person-outline"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Arjun Kumar"
            testID="signup-name"
          />
          <TextField
            label="Email Address"
            leftIcon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            testID="signup-email"
          />
          <TextField
            label="Password"
            leftIcon="lock-closed-outline"
            value={password}
            onChangeText={setPassword}
            isPassword
            placeholder="Create a strong password"
            testID="signup-password"
          />

          <View style={styles.criteriaRow}>
            {[
              { ok: hasLen, label: '8+ chars' },
              { ok: hasCase, label: 'Upper & lower' },
              { ok: hasDigit, label: 'Number' },
            ].map((rule) => (
              <View key={rule.label} style={[styles.criterionPill, rule.ok && styles.criterionOk]}>
                <Ionicons
                  name={rule.ok ? 'checkmark-circle' : 'ellipse-outline'}
                  size={13}
                  color={rule.ok ? THEME_TOKENS.colors.healthText : THEME_TOKENS.colors.inkMuted}
                />
                <Text style={[styles.criterionText, rule.ok && styles.criterionTextOk]}>
                  {rule.label}
                </Text>
              </View>
            ))}
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
              <Text style={styles.error} testID="signup-error">
                {error}
              </Text>
            </View>
          ) : null}

          <Button
            title="Create Account"
            iconName="arrow-forward-outline"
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
  criteriaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  criterionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME_TOKENS.colors.surfaceSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: THEME_TOKENS.radii.full,
  },
  criterionOk: {
    backgroundColor: THEME_TOKENS.colors.healthSoft,
  },
  criterionText: { fontSize: 11, fontWeight: '600', color: THEME_TOKENS.colors.inkMuted },
  criterionTextOk: { color: THEME_TOKENS.colors.healthText },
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
});
