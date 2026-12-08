import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { THEME_TOKENS, verifyOtpSchema, type OtpPurpose } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function VerifyOtpScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; purpose?: OtpPurpose }>();
  const email = params.email ?? '';
  const purpose: OtpPurpose = params.purpose ?? 'VERIFY_EMAIL';
  const user = useSessionStore((s) => s.user);
  const setUser = useSessionStore((s) => s.setUser);

  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleVerify = async () => {
    setError(null);
    const parsed = verifyOtpSchema.safeParse({
      email,
      purpose,
      code,
      newPassword: purpose === 'RESET_PASSWORD' ? newPassword : undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid verification details');
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: parsed.data,
        auth: false,
      });
      if (purpose === 'VERIFY_EMAIL' && user) {
        setUser({ ...user, emailVerified: true });
        router.replace('/(onboarding)/profile');
      } else {
        router.replace('/(auth)/sign-in');
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Verification failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Enter verification code</Text>
      <Text style={styles.subtitle}>Checking code for {email || 'your account'}</Text>

      <Card style={styles.card}>
        <TextField
          label="6-Digit OTP Code"
          value={code}
          onChangeText={setCode}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="123456"
        />
        {purpose === 'RESET_PASSWORD' ? (
          <TextField
            label="New Password"
            value={newPassword}
            onChangeText={setNewPassword}
            isPassword
            placeholder="Create new strong password"
          />
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Verify" onPress={() => void handleVerify()} loading={loading} />
        {purpose === 'VERIFY_EMAIL' ? (
          <Button
            title="Skip Verification for Now"
            variant="ghost"
            onPress={() => router.replace('/(onboarding)/profile')}
          />
        ) : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  title: { fontSize: 24, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary },
  card: { gap: 14 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
