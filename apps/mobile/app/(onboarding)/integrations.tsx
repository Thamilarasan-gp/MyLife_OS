import React, { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card, StepHeader } from '../../src/design-system';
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
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <StepHeader step={4} sectionLabel="Ecosystem Connections" />

      <View style={styles.headerBlock}>
        <Text style={styles.title}>Connect your ecosystem</Text>
        <Text style={styles.subtitle}>
          Permissions activate progressively by phase and never run silently in the background.
        </Text>
      </View>

      <Card variant="elevated" padded={false} style={styles.groupedCard}>
        <View style={styles.rowItem}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.primarySoft }]}>
            <Ionicons name="notifications-outline" size={20} color={THEME_TOKENS.colors.primary} />
          </View>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>Push Notifications</Text>
            <Text style={styles.rowSub}>
              Delivers 7:00 AM briefings, call nudges, and Pending Approval alerts.
            </Text>
            <View style={styles.rowAction}>
              <Button
                title={notifStatus === 'granted' ? 'Notifications Enabled' : 'Enable Notifications'}
                variant={notifStatus === 'granted' ? 'secondary' : 'primary'}
                iconName={notifStatus === 'granted' ? 'checkmark-circle-outline' : 'notifications'}
                onPress={() => void handleEnableNotifications()}
                style={styles.compactBtn}
              />
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.rowItem}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.careerSoft }]}>
            <Ionicons name="mail-outline" size={20} color={THEME_TOKENS.colors.careerAccent} />
          </View>
          <View style={styles.rowText}>
            <View style={styles.titleLine}>
              <Text style={styles.rowTitle}>Gmail & Google Calendar</Text>
              <Badge label="Phase 3" tone="career" />
            </View>
            <Text style={styles.rowSub}>
              Read-only career email triage and human-approved calendar adds activate in Phase 3.
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.rowItem}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.healthSoft }]}>
            <Ionicons name="heart-outline" size={20} color={THEME_TOKENS.colors.healthAccent} />
          </View>
          <View style={styles.rowText}>
            <View style={styles.titleLine}>
              <Text style={styles.rowTitle}>Health Connect / HealthKit</Text>
              <Badge label="Phase 4" tone="health" />
            </View>
            <Text style={styles.rowSub}>
              Sleep, steps, heart rate, and blood pressure sync activate in Phase 4.
            </Text>
          </View>
        </View>
      </Card>

      <Button
        title="Continue to Privacy & AI"
        iconName="arrow-forward-outline"
        onPress={() => router.push('/(onboarding)/privacy')}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 32 },
  headerBlock: { gap: 4 },
  title: { fontSize: 25, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.4 },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  groupedCard: { overflow: 'hidden' },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
    padding: 16,
  },
  iconWell: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 4 },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  rowSub: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 19 },
  rowAction: { marginTop: 8, alignSelf: 'flex-start' },
  compactBtn: { minHeight: 40, paddingHorizontal: 14 },
  divider: { height: 1, backgroundColor: THEME_TOKENS.colors.border, marginLeft: 72 },
});
