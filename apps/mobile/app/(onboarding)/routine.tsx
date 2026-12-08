import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, updateRoutineSchema } from '@mylife/shared';
import { Button, Card, StepHeader, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';

export default function OnboardingRoutineScreen() {
  const router = useRouter();

  const [wakeTimeLocal, setWakeTimeLocal] = useState('07:00');
  const [sleepTimeLocal, setSleepTimeLocal] = useState('23:00');
  const [morningBriefTimeLocal, setMorningBriefTimeLocal] = useState('07:00');
  const [nightReviewTimeLocal, setNightReviewTimeLocal] = useState('22:00');
  const [sleepHours, setSleepHours] = useState('7');
  const [stepsTarget, setStepsTarget] = useState('8000');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setError(null);
    const parsed = updateRoutineSchema.safeParse({
      wakeTimeLocal,
      sleepTimeLocal,
      morningBriefTimeLocal,
      nightReviewTimeLocal,
      sleepTargetMinutes: Math.round((Number(sleepHours) || 7) * 60),
      stepsTarget: Number(stepsTarget) || 8000,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Use 24h HH:MM format');
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/onboarding/routine', { method: 'PUT', body: parsed.data });
      router.push('/(onboarding)/priorities');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save routine');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <StepHeader step={2} sectionLabel="Daily Schedule" />

      <View style={styles.headerBlock}>
        <Text style={styles.title}>Shape your daily rhythm</Text>
        <Text style={styles.subtitle}>
          Drives your morning AI briefing, night reflection, and daily movement targets.
        </Text>
      </View>

      <Card variant="elevated" style={styles.card}>
        <View style={styles.sectionHeader}>
          <Ionicons name="sunny-outline" size={18} color={THEME_TOKENS.colors.financeAccent} />
          <Text style={styles.sectionTitle}>Sleep & Briefing Schedule (24h)</Text>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextField
              label="Wake Time"
              leftIcon="sunny-outline"
              value={wakeTimeLocal}
              onChangeText={setWakeTimeLocal}
              placeholder="07:00"
            />
          </View>
          <View style={styles.col}>
            <TextField
              label="Sleep Time"
              leftIcon="moon-outline"
              value={sleepTimeLocal}
              onChangeText={setSleepTimeLocal}
              placeholder="23:00"
            />
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextField
              label="Morning Brief"
              leftIcon="notifications-outline"
              value={morningBriefTimeLocal}
              onChangeText={setMorningBriefTimeLocal}
              placeholder="07:00"
            />
          </View>
          <View style={styles.col}>
            <TextField
              label="Night Review"
              leftIcon="sparkles-outline"
              value={nightReviewTimeLocal}
              onChangeText={setNightReviewTimeLocal}
              placeholder="22:00"
            />
          </View>
        </View>
      </Card>

      <Card variant="elevated" style={styles.card}>
        <View style={styles.sectionHeader}>
          <Ionicons name="fitness-outline" size={18} color={THEME_TOKENS.colors.healthAccent} />
          <Text style={styles.sectionTitle}>Baseline Wellness Targets</Text>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.col}>
            <TextField
              label="Sleep Goal (hrs)"
              leftIcon="bed-outline"
              value={sleepHours}
              onChangeText={setSleepHours}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.col}>
            <TextField
              label="Daily Steps"
              leftIcon="walk-outline"
              value={stepsTarget}
              onChangeText={setStepsTarget}
              keyboardType="numeric"
            />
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
        title="Continue to Priorities"
        iconName="arrow-forward-outline"
        onPress={() => void handleSave()}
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
  card: { gap: 14 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  twoCol: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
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
