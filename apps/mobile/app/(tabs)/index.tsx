import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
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

export default function HomeDashboardScreen() {
  const { user, clearSession } = useSessionStore();
  const meQuery = useQuery({
    queryKey: ['me'],
    queryFn: () => apiRequest<MeResponse>('/me'),
  });

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <ScreenState
        loading={meQuery.isLoading}
        error={meQuery.error instanceof Error ? meQuery.error.message : null}
        onRetry={() => void meQuery.refetch()}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.greeting}>Good day, {meQuery.data?.user.fullName ?? user?.fullName}</Text>
            <Text style={styles.subtext}>
              Your Life. One System. • {meQuery.data?.user.ianaTimezone ?? 'UTC'}
            </Text>
          </View>
          <Badge label="Phase 0 Active" tone="primary" />
        </View>

        <Card style={styles.briefCard}>
          <View style={styles.briefRow}>
            <View style={styles.briefTextCol}>
              <Badge label="Daily Rhythm Ready" tone="career" />
              <Text style={styles.cardTitle}>Morning & Night Briefings Configured</Text>
              <Text style={styles.bodyText}>
                Morning brief at {meQuery.data?.preferences.morningBriefTimeLocal ?? '07:00'} • Night
                review at {meQuery.data?.preferences.nightReviewTimeLocal ?? '22:00'}
              </Text>
            </View>
            <ProgressRing progress={1} size={76} label="Ready" />
          </View>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>Active Targets</Text>
          <View style={styles.targetsGrid}>
            <View style={styles.targetBox}>
              <Text style={styles.targetLabel}>Savings Target</Text>
              <Text style={styles.targetValue}>
                {meQuery.data?.preferences.monthlySavingsTarget.currency}{' '}
                {meQuery.data?.preferences.monthlySavingsTarget.amountDecimal ?? '0.00'}
              </Text>
            </View>
            <View style={styles.targetBox}>
              <Text style={styles.targetLabel}>Sleep Target</Text>
              <Text style={styles.targetValue}>
                {((meQuery.data?.preferences.sleepTargetMinutes ?? 420) / 60).toFixed(1)} hrs
              </Text>
            </View>
          </View>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>Phase 1 Modules Queued Next</Text>
          <Text style={styles.bodyText}>
            Daily Operations (`S078`–`S087`), Relationship Cadences (`S032`–`S039`), Automated 7 AM
            Briefings, and Pending Approvals Inbox (`S031`) activate in Phase 1.
          </Text>
        </Card>

        <Button title="Sign Out" variant="secondary" onPress={() => void clearSession()} />
      </ScreenState>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: THEME_TOKENS.colors.canvas,
  },
  content: {
    padding: THEME_TOKENS.spacing.lg,
    gap: THEME_TOKENS.spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    color: THEME_TOKENS.colors.inkPrimary,
  },
  subtext: {
    fontSize: 13,
    color: THEME_TOKENS.colors.inkSecondary,
    marginTop: 2,
  },
  briefCard: {
    gap: 12,
  },
  briefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  briefTextCol: {
    flex: 1,
    gap: 6,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: THEME_TOKENS.colors.inkPrimary,
  },
  bodyText: {
    fontSize: 14,
    color: THEME_TOKENS.colors.inkSecondary,
    lineHeight: 20,
    marginTop: 4,
  },
  targetsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  targetBox: {
    flex: 1,
    padding: 12,
    borderRadius: THEME_TOKENS.radii.md,
    backgroundColor: THEME_TOKENS.colors.surfaceSubtle,
  },
  targetLabel: {
    fontSize: 12,
    color: THEME_TOKENS.colors.inkSecondary,
  },
  targetValue: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME_TOKENS.colors.inkPrimary,
    marginTop: 4,
  },
});
