import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useRouter } from 'expo-router';
import { THEME_TOKENS, updateRoutineSchema } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Daily Routine (`S012`)</Text>
      <Text style={styles.subtitle}>Drives your 7 AM morning brief and 10 PM night review.</Text>

      <Card style={styles.card}>
        <TextField label="Wake Time (HH:MM)" value={wakeTimeLocal} onChangeText={setWakeTimeLocal} />
        <TextField
          label="Morning Briefing Time"
          value={morningBriefTimeLocal}
          onChangeText={setMorningBriefTimeLocal}
        />
        <TextField
          label="Night Review Time"
          value={nightReviewTimeLocal}
          onChangeText={setNightReviewTimeLocal}
        />
        <TextField label="Sleep Time (HH:MM)" value={sleepTimeLocal} onChangeText={setSleepTimeLocal} />
        <TextField
          label="Daily Sleep Target (Hours)"
          value={sleepHours}
          onChangeText={setSleepHours}
          keyboardType="numeric"
        />
        <TextField
          label="Daily Steps Target"
          value={stepsTarget}
          onChangeText={setStepsTarget}
          keyboardType="numeric"
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button title="Continue" onPress={() => void handleSave()} loading={loading} />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  title: { fontSize: 22, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary },
  card: { gap: 12 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
