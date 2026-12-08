import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, supportedCurrencySchema, type SupportedCurrency } from '@mylife/shared';
import { Badge, Button, Card, StepHeader, TextField } from '../../src/design-system';
import { API_BASE_URL, ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

const CURRENCIES: Array<{ code: SupportedCurrency; symbol: string }> = [
  { code: 'INR', symbol: '₹' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'AED', symbol: 'د.إ' },
  { code: 'SGD', symbol: 'S$' },
];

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
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarStatus, setAvatarStatus] = useState<string>('Tap to upload photo');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const initials = (fullName || 'ML')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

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

    setAvatarUri(asset.uri);
    try {
      setAvatarStatus('Uploading photo...');
      const mimeType = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const fileResp = await fetch(asset.uri);
      const blob = await fileResp.blob();
      const init = await apiRequest<{
        objectId: string;
        mode: 'local_put' | 'cloudinary_direct';
        uploadUrl: string;
        fields?: Record<string, string | number>;
      }>('/storage/upload-init', {
        method: 'POST',
        body: { category: 'AVATAR', mimeType, sizeBytes: blob.size || 1024 },
      });

      if (init.mode === 'cloudinary_direct' && init.fields) {
        const formData = new FormData();
        for (const [k, v] of Object.entries(init.fields)) {
          formData.append(k, String(v));
        }
        formData.append('file', {
          uri: asset.uri,
          type: mimeType,
          name: mimeType === 'image/png' ? 'avatar.png' : 'avatar.jpg',
        } as unknown as Blob);

        const cloudRes = await fetch(init.uploadUrl, { method: 'POST', body: formData });
        if (!cloudRes.ok) {
          throw new Error('Failed to upload photo to media vault');
        }
        const uploaded = (await cloudRes.json()) as {
          public_id: string;
          asset_id?: string;
          version: number;
          signature: string;
          format: string;
          bytes: number;
        };
        await apiRequest('/storage/confirm', {
          method: 'POST',
          body: {
            objectId: init.objectId,
            publicId: uploaded.public_id,
            assetId: uploaded.asset_id,
            version: uploaded.version,
            signature: uploaded.signature,
            format: uploaded.format,
            bytes: uploaded.bytes,
          },
        });
      } else {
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
      }

      await apiRequest('/onboarding/avatar', {
        method: 'PUT',
        body: { objectId: init.objectId },
      });
      setAvatarStatus('Photo verified & saved');
    } catch (err) {
      setAvatarStatus('Upload failed — tap to retry');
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
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <StepHeader step={1} sectionLabel="Personal Identity" />

      <View style={styles.headerBlock}>
        <Text style={styles.title}>Set up your profile</Text>
        <Text style={styles.subtitle}>
          Personalize your identity, local timezone, and home currency.
        </Text>
      </View>

      <Card variant="elevated" style={styles.avatarCard}>
        <Pressable onPress={() => void handlePickPhoto()} style={styles.avatarTap}>
          <View style={styles.avatarRing}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.avatarImg} />
            ) : (
              <Text style={styles.avatarInitials}>{initials || 'ML'}</Text>
            )}
            <View style={styles.cameraBadge}>
              <Ionicons name="camera" size={14} color="#FFFFFF" />
            </View>
          </View>
          <View style={styles.avatarMeta}>
            <Text style={styles.avatarTitle}>Profile Photo</Text>
            <Badge
              label={avatarStatus}
              tone={avatarStatus.includes('saved') ? 'health' : 'neutral'}
            />
          </View>
        </Pressable>
      </Card>

      <Card variant="elevated" style={styles.card}>
        <TextField
          label="Full Name"
          leftIcon="person-outline"
          value={fullName}
          onChangeText={setFullName}
        />
        <TextField
          label="IANA Timezone"
          leftIcon="globe-outline"
          value={ianaTimezone}
          onChangeText={setIanaTimezone}
          helperText="Aligns 7:00 AM briefings and habit streaks with your local clock."
        />

        <View style={styles.currencyBlock}>
          <Text style={styles.label}>Primary Currency</Text>
          <View style={styles.chipGrid}>
            {CURRENCIES.map((c) => {
              const active = currency === c.code;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => setCurrency(c.code)}
                  style={[styles.currencyPill, active && styles.currencyPillActive]}
                >
                  <Text style={[styles.currencySymbol, active && styles.currencyTextActive]}>
                    {c.symbol}
                  </Text>
                  <Text style={[styles.currencyCode, active && styles.currencyTextActive]}>
                    {c.code}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Card>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <Button
        title="Continue to Daily Routine"
        iconName="arrow-forward-outline"
        onPress={() => void handleNext()}
        loading={loading}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 32 },
  headerBlock: { gap: 4 },
  title: { fontSize: 25, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.4 },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  avatarCard: { padding: 16 },
  avatarTap: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatarRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    borderWidth: 2,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: { width: 74, height: 74, borderRadius: 37 },
  avatarInitials: { fontSize: 24, fontWeight: '800', color: THEME_TOKENS.colors.primaryText },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: THEME_TOKENS.colors.primary,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMeta: { flex: 1, gap: 6 },
  avatarTitle: { fontSize: 16, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  card: { gap: 14 },
  currencyBlock: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600', color: THEME_TOKENS.colors.inkPrimary },
  chipGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  currencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: THEME_TOKENS.colors.canvas,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
  },
  currencyPillActive: {
    backgroundColor: THEME_TOKENS.colors.primary,
    borderColor: THEME_TOKENS.colors.primary,
  },
  currencySymbol: { fontSize: 14, fontWeight: '700', color: THEME_TOKENS.colors.inkSecondary },
  currencyCode: { fontSize: 13, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  currencyTextActive: { color: '#FFFFFF' },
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
