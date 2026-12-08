import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, forgotPasswordSchema } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleRequestOtp = async () => {
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError('Enter a valid email address');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: parsed.data,
        auth: false,
      });
      router.push({
        pathname: '/(auth)/verify-otp',
        params: { email: parsed.data.email, purpose: 'RESET_PASSWORD' },
      });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to send reset code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Reset your password</Text>
      <Text style={styles.subtitle}>
        We will send a 6-digit verification code if an account matches your email.
      </Text>
      <Card style={styles.card}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.com"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Send Verification Code" onPress={() => void handleRequestOtp()} loading={loading} />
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
