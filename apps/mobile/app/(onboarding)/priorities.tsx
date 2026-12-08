import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { LIFE_PRIORITY_OPTIONS, THEME_TOKENS } from '@mylife/shared';
import { Button, Card, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

type PriorityOption = (typeof LIFE_PRIORITY_OPTIONS)[number];

export default function OnboardingPrioritiesScreen() {
  const router = useRouter();
  const currency = useSessionStore((s) => s.user?.currency ?? 'INR');

  const [selected, setSelected] = useState<PriorityOption[]>(['RELATIONSHIPS', 'CAREER', 'FINANCE']);
  const [savingsDecimal, setSavingsDecimal] = useState('10000.00');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const togglePriority = (item: PriorityOption) => {
    setSelected((prev) =>
      prev.includes(item) ? prev.filter((p) => p !== item) : [...prev, item],
    );
  };

  const handleSave = async () => {
    setError(null);
    if (selected.length === 0) {
      setError('Select at least one life priority.');
      return;
    }

    setLoading(true);
    try {
      await apiRequest('/onboarding/priorities', {
        method: 'PUT',
        body: { priorities: selected },
      });
      await apiRequest('/onboarding/goals', {
        method: 'PUT',
        body: {
          monthlySavingsTargetDecimal: savingsDecimal,
          starterHabits: [
            { title: 'Daily DSA Practice', skillCategory: 'DSA', targetMinutes: 60 },
          ],
        },
      });
      router.push('/(onboarding)/integrations');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to save goals');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Priorities & Goals (`S013`–`S014`)</Text>
      <Text style={styles.subtitle}>Choose what matters most right now.</Text>

      <Card style={styles.card}>
        <View style={styles.grid}>
          {LIFE_PRIORITY_OPTIONS.map((item) => {
            const active = selected.includes(item);
            return (
              <Button
                key={item}
                title={item.replace('_', ' ')}
                variant={active ? 'primary' : 'secondary'}
                onPress={() => togglePriority(item)}
                style={styles.chip}
              />
            );
          })}
        </View>

        <TextField
          label={`Monthly Savings Target (${currency})`}
          value={savingsDecimal}
          onChangeText={setSavingsDecimal}
          keyboardType="decimal-pad"
          helperText="Stored with exact integer minor-unit precision."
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
  card: { gap: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, paddingHorizontal: 12 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
