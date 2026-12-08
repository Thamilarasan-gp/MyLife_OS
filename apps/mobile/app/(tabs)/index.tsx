import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card, ProgressRing, ScreenState } from '../../src/design-system';
import { apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

interface MeResponse {
  user: {
    id: string;
    fullName: string;
    ianaTimezone: string;
    currency: string;
    emailVerified: boolean;
    onboardingCompleted: boolean;
    avatarDownloadUrl?: string | null;
  };
  preferences: {
    morningBriefTimeLocal: string;
    nightReviewTimeLocal: string;
    sleepTargetMinutes: number;
    stepsTarget: number;
    monthlySavingsTarget: {
      amountDecimal: string;
      currency: string;
    };
    priorities: string[];
  };
}

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeDashboardScreen() {
  const { user, clearSession } = useSessionStore();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiRequest<MeResponse>('/me'),
  });

  const displayName = meQuery.data?.user.fullName ?? user?.fullName ?? 'Friend';
  const initials = displayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const priorities = meQuery.data?.preferences.priorities ?? [];

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <ScreenState
        loading={meQuery.isLoading}
        error={meQuery.error instanceof Error ? meQuery.error.message : null}
        onRetry={() => void meQuery.refetch()}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTextCol}>
            <Text style={styles.greeting}>
              {getGreetingPrefix()}, {displayName}
            </Text>
            <View style={styles.subMetaRow}>
              <Ionicons name="globe-outline" size={13} color={THEME_TOKENS.colors.inkMuted} />
              <Text style={styles.subtext}>
                {meQuery.data?.user.ianaTimezone ?? 'UTC'} • Phase 0 Active
              </Text>
            </View>
          </View>
          <View style={styles.avatarCircle}>
            {meQuery.data?.user.avatarDownloadUrl ? (
              <Image
                source={{ uri: meQuery.data.user.avatarDownloadUrl }}
                style={styles.avatarImage}
              />
            ) : (
              <Text style={styles.avatarInitials}>{initials || 'ML'}</Text>
            )}
          </View>
        </View>

        <Card variant="tinted" style={styles.briefCard}>
          <View style={styles.briefRow}>
            <View style={styles.briefTextCol}>
              <Badge label="Daily Briefing Rhythm" tone="primary" iconName="sparkles" />
              <Text style={styles.briefTitle}>Schedule Synchronized</Text>
              <Text style={styles.briefDesc}>
                Morning brief at {meQuery.data?.preferences.morningBriefTimeLocal ?? '07:00'} • Night
                review at {meQuery.data?.preferences.nightReviewTimeLocal ?? '22:00'}
              </Text>
            </View>
            <ProgressRing progress={1} size={74} strokeWidth={7} label="Ready" />
          </View>
        </Card>

        <View style={styles.bentoGrid}>
          <Card variant="elevated" style={styles.bentoTile}>
            <View style={[styles.metricIcon, { backgroundColor: THEME_TOKENS.colors.financeSoft }]}>
              <Ionicons name="wallet-outline" size={18} color={THEME_TOKENS.colors.financeAccent} />
            </View>
            <Text style={styles.metricLabel}>Savings Target</Text>
            <Text style={styles.metricValue}>
              {meQuery.data?.preferences.monthlySavingsTarget.currency ?? 'INR'}{' '}
              {meQuery.data?.preferences.monthlySavingsTarget.amountDecimal ?? '0.00'}
            </Text>
          </Card>

          <Card variant="elevated" style={styles.bentoTile}>
            <View style={[styles.metricIcon, { backgroundColor: THEME_TOKENS.colors.healthSoft }]}>
              <Ionicons name="bed-outline" size={18} color={THEME_TOKENS.colors.healthAccent} />
            </View>
            <Text style={styles.metricLabel}>Sleep Goal</Text>
            <Text style={styles.metricValue}>
              {((meQuery.data?.preferences.sleepTargetMinutes ?? 420) / 60).toFixed(1)} hrs
            </Text>
          </Card>

          <Card variant="elevated" style={styles.bentoTile}>
            <View style={[styles.metricIcon, { backgroundColor: THEME_TOKENS.colors.careerSoft }]}>
              <Ionicons name="walk-outline" size={18} color={THEME_TOKENS.colors.careerAccent} />
            </View>
            <Text style={styles.metricLabel}>Daily Steps Goal</Text>
            <Text style={styles.metricValue}>
              {(meQuery.data?.preferences.stepsTarget ?? 8000).toLocaleString()}
            </Text>
          </Card>

          <Card variant="elevated" style={styles.bentoTile}>
            <View style={[styles.metricIcon, { backgroundColor: THEME_TOKENS.colors.growthSoft }]}>
              <Ionicons name="layers-outline" size={18} color={THEME_TOKENS.colors.growthAccent} />
            </View>
            <Text style={styles.metricLabel}>Focus Pillars</Text>
            <Text style={styles.metricValue}>{priorities.length} Active</Text>
          </Card>
        </View>

        {priorities.length > 0 ? (
          <Card variant="elevated" style={styles.sectionCard}>
            <Text style={styles.cardTitle}>Selected Priorities</Text>
            <View style={styles.priorityChips}>
              {priorities.map((p) => (
                <Badge key={p} label={p.replace('_', ' ')} tone="primary" />
              ))}
            </View>
          </Card>
        ) : null}

        <Card style={styles.sectionCard}>
          <View style={styles.roadmapHeader}>
            <Badge label="Phase 1 Up Next" tone="career" iconName="rocket-outline" />
          </View>
          <Text style={styles.cardTitle}>Queued Capabilities</Text>
          <Text style={styles.bodyText}>
            Daily Operations calendar views, Relationship Check-in Cadences, Automated 7 AM
            Briefings, and the Pending Approvals Inbox activate next in Phase 1.
          </Text>
        </Card>

        <Button
          title="Sign Out"
          variant="secondary"
          iconName="log-out-outline"
          onPress={() => void clearSession()}
        />
      </ScreenState>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas },
  content: { padding: 18, gap: 14, paddingBottom: 32 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  headerTextCol: { flex: 1, gap: 4 },
  greeting: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
    color: THEME_TOKENS.colors.inkPrimary,
  },
  subMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  subtext: { fontSize: 13, fontWeight: '500', color: THEME_TOKENS.colors.inkMuted },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 46, height: 46 },
  avatarInitials: { fontSize: 16, fontWeight: '800', color: THEME_TOKENS.colors.primaryText },
  briefCard: { padding: 16 },
  briefRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  briefTextCol: { flex: 1, gap: 6 },
  briefTitle: { fontSize: 17, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  briefDesc: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 19 },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bentoTile: {
    width: '48.4%',
    padding: 15,
    gap: 8,
  },
  metricIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: { fontSize: 12, fontWeight: '600', color: THEME_TOKENS.colors.inkMuted },
  metricValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
    color: THEME_TOKENS.colors.inkPrimary,
  },
  sectionCard: { gap: 10 },
  priorityChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  roadmapHeader: { flexDirection: 'row', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  bodyText: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
});
