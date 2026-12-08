import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
      <View style={styles.iconHeader}>
        <View style={styles.iconWell}>
          <Ionicons name="key-outline" size={24} color={THEME_TOKENS.colors.primary} />
        </View>
        <Text style={styles.title}>Reset your password</Text>
        <Text style={styles.subtitle}>
          Enter your account email and we will dispatch a 6-digit verification code.
        </Text>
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
        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}
        <Button
          title="Send Verification Code"
          iconName="send-outline"
          onPress={() => void handleRequestOtp()}
          loading={loading}
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 18 },
  iconHeader: { gap: 8 },
  iconWell: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: { fontSize: 26, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.4 },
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
});
