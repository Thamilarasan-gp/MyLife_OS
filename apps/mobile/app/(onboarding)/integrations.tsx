import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card } from '../../src/design-system';
import { apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

export default function OnboardingIntegrationsScreen() {
  const router = useRouter();
  const tz = useSessionStore((s) => s.user?.ianaTimezone ?? 'UTC');
  const [notifStatus, setNotifStatus] = useState<'pending' | 'granted' | 'skipped'>('pending');

  const handleEnableNotifications = async () => {
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === 'granted') {
        setNotifStatus('granted');
        await apiRequest('/devices/register', {
          method: 'POST',
          body: {
            expoPushToken: `ExponentPushToken[local-${Platform.OS}-${Date.now()}]`,
            platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
            appVersion: '0.1.0',
            ianaTimezone: tz,
          },
        }).catch(() => undefined);
      } else {
        setNotifStatus('skipped');
      }
    } catch {
      setNotifStatus('skipped');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Connections & Permissions (`S015`–`S018`)</Text>
      <Text style={styles.subtitle}>
        External integrations activate progressively per phase — no permissions are taken silently.
      </Text>

      <Card style={styles.card}>
        <Badge label="Active in Phase 0 • S018" tone="primary" />
        <Text style={styles.cardTitle}>Push Notifications</Text>
        <Text style={styles.body}>
          Required for 7:00 AM briefings, call nudges, and Pending Approval alerts.
        </Text>
        <Button
          title={notifStatus === 'granted' ? 'Notifications Enabled' : 'Enable Notifications'}
          variant={notifStatus === 'granted' ? 'secondary' : 'primary'}
          onPress={() => void handleEnableNotifications()}
        />
      </Card>

      <Card style={styles.card}>
        <Badge label="Activates in Phase 3 • S015 & S016" tone="career" />
        <Text style={styles.cardTitle}>Gmail & Google Calendar</Text>
        <Text style={styles.body}>
          Read-only career email intelligence (`gmail.readonly`) and human-approved calendar adds
          can be connected in Settings once Phase 3 lands.
        </Text>
      </Card>

      <Card style={styles.card}>
        <Badge label="Activates in Phase 4 • S017" tone="health" />
        <Text style={styles.cardTitle}>Health Connect / Apple HealthKit</Text>
        <Text style={styles.body}>
          Sleep, steps, heart rate, and BP device sync activate in Phase 4 (manual logging supported
          too).
        </Text>
      </Card>

      <Button title="Continue to Privacy & AI" onPress={() => router.push('/(onboarding)/privacy')} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 14 },
  title: { fontSize: 22, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  card: { gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  body: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 19 },
});
