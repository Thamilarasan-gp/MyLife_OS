import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, supportedCurrencySchema, type SupportedCurrency } from '@mylife/shared';
import { Badge, Button, Card, TextField } from '../../src/design-system';
import { API_BASE_URL, ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

const CURRENCIES: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

export default function OnboardingProfileScreen() {
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const accessToken = useSessionStore((s) => s.accessToken);
  const setUser = useSessionStore((s) => s.setUser);

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [ianaTimezone, setIanaTimezone] = useState(
    user?.ianaTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
  );
  const [currency, setCurrency] = useState<SupportedCurrency>(user?.currency ?? 'INR');
  const [avatarStatus, setAvatarStatus] = useState<string>('Optional photo');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handlePickPhoto = async () => {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo library permission is required to pick an avatar.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
      allowsEditing: true,
    });
    const asset = picked.assets?.[0];
    if (picked.canceled || !asset) return;

    try {
      setAvatarStatus('Uploading...');
      const mimeType = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const fileResp = await fetch(asset.uri);
      const blob = await fileResp.blob();
      const init = await apiRequest<{ objectId: string; uploadUrl: string }>(
        '/storage/upload-init',
        {
          method: 'POST',
          body: { category: 'AVATAR', mimeType, sizeBytes: blob.size || 1024 },
        },
      );
      const uploadRes = await fetch(`${API_BASE_URL.replace(/\/api\/v1$/, '')}${init.uploadUrl}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken ?? ''}`,
          'Content-Type': mimeType,
        },
        body: blob,
      });
      if (!uploadRes.ok) {
        throw new Error('Failed to verify uploaded photo');
      }
      await apiRequest('/onboarding/avatar', {
        method: 'PUT',
        body: { objectId: init.objectId },
      });
      setAvatarStatus('Photo verified & saved');
    } catch (err) {
      setAvatarStatus('Upload failed');
      setError(err instanceof Error ? err.message : 'Unable to upload photo');
    }
  };

  const handleNext = async () => {
    setError(null);
    if (!supportedCurrencySchema.safeParse(currency).success) {
      setError('Select a valid currency');
      return;
    }
    setLoading(true);
    try {
      await apiRequest('/onboarding/profile', {
        method: 'PUT',
        body: { fullName, ianaTimezone, currency },
      });
      if (user) {
        setUser({ ...user, fullName, ianaTimezone, currency });
      }
      router.push('/(onboarding)/routine');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save profile');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Set up your profile (`S010`–`S011`)</Text>
      <Text style={styles.subtitle}>Personalize your timezone and home currency.</Text>

      <Card style={styles.card}>
        <TextField label="Full Name" value={fullName} onChangeText={setFullName} />
        <TextField
          label="IANA Timezone"
          value={ianaTimezone}
          onChangeText={setIanaTimezone}
          helperText="Used so 7:00 AM briefings and habit dates align with your local clock."
        />

        <Text style={styles.label}>Primary Currency</Text>
        <View style={styles.chipRow}>
          {CURRENCIES.map((c) => (
            <Button
              key={c}
              title={c}
              variant={currency === c ? 'primary' : 'secondary'}
              onPress={() => setCurrency(c)}
              style={styles.chipBtn}
            />
          ))}
        </View>

        <View style={styles.photoRow}>
          <Badge label={avatarStatus} tone="neutral" />
          <Button title="Choose Profile Photo" variant="secondary" onPress={() => void handlePickPhoto()} />
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Continue" onPress={() => void handleNext()} loading={loading} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  title: { fontSize: 22, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary },
  card: { gap: 14 },
  label: { fontSize: 14, fontWeight: '600', color: THEME_TOKENS.colors.inkPrimary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipBtn: { minHeight: 38, paddingHorizontal: 14 },
  photoRow: { gap: 8, marginTop: 4 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
