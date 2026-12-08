import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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

  const inputRef = useRef<TextInput>(null);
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
      <View style={styles.headerBlock}>
        <View style={styles.iconWell}>
          <Ionicons name="shield-checkmark-outline" size={24} color={THEME_TOKENS.colors.primary} />
        </View>
        <Text style={styles.title}>Enter verification code</Text>
        <Text style={styles.subtitle}>
          Enter the 6-digit OTP code for {email || 'your account'}.
        </Text>
      </View>

      <Card variant="elevated" style={styles.card}>
        <Text style={styles.boxLabel}>6-Digit Security Code</Text>
        <Pressable
          style={styles.otpBoxesRow}
          onPress={() => inputRef.current?.focus()}
        >
          {[0, 1, 2, 3, 4, 5].map((idx) => {
            const char = code[idx] ?? '';
            const isCurrent = code.length === idx;
            return (
              <View
                key={idx}
                style={[
                  styles.otpCell,
                  Boolean(char) && styles.otpCellFilled,
                  isCurrent && styles.otpCellActive,
                ]}
              >
                <Text style={styles.otpDigit}>{char}</Text>
              </View>
            );
          })}
        </Pressable>

        <TextInput
          ref={inputRef}
          value={code}
          onChangeText={(txt) => setCode(txt.replace(/[^0-9]/g, '').slice(0, 6))}
          keyboardType="number-pad"
          maxLength={6}
          placeholder="Enter 6-digit code"
          placeholderTextColor={THEME_TOKENS.colors.inkMuted}
          style={styles.fallbackInput}
        />

        {purpose === 'RESET_PASSWORD' ? (
          <TextField
            label="New Password"
            leftIcon="lock-closed-outline"
            value={newPassword}
            onChangeText={setNewPassword}
            isPassword
            placeholder="Create new strong password"
          />
        ) : null}

        {error ? (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}

        <Button
          title="Verify Code"
          iconName="checkmark-outline"
          onPress={() => void handleVerify()}
          loading={loading}
        />

        {purpose === 'VERIFY_EMAIL' ? (
          <Button
            title="Continue to Setup for Now"
            variant="ghost"
            onPress={() => router.replace('/(onboarding)/profile')}
          />
        ) : null}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 18 },
  headerBlock: { gap: 8 },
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
  boxLabel: { fontSize: 13, fontWeight: '600', color: THEME_TOKENS.colors.inkPrimary },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  otpCell: {
    flex: 1,
    height: 54,
    borderRadius: 13,
    backgroundColor: THEME_TOKENS.colors.canvas,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpCellActive: {
    borderColor: THEME_TOKENS.colors.primary,
    borderWidth: 1.5,
    backgroundColor: THEME_TOKENS.colors.surface,
  },
  otpCellFilled: {
    borderColor: THEME_TOKENS.colors.inkPrimary,
    backgroundColor: THEME_TOKENS.colors.surface,
  },
  otpDigit: {
    fontSize: 22,
    fontWeight: '800',
    color: THEME_TOKENS.colors.inkPrimary,
  },
  fallbackInput: {
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    backgroundColor: THEME_TOKENS.colors.canvas,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: THEME_TOKENS.colors.inkPrimary,
    textAlign: 'center',
    letterSpacing: 6,
    fontWeight: '700',
  },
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
