import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { LIFE_PRIORITY_OPTIONS, THEME_TOKENS } from '@mylife/shared';
import { Button, Card, StepHeader, TextField } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

type PriorityOption = (typeof LIFE_PRIORITY_OPTIONS)[number];

const PRIORITY_META: Record<
  PriorityOption,
  { label: string; icon: keyof typeof Ionicons.glyphMap; color: string; soft: string }
> = {
  RELATIONSHIPS: {
    label: 'Relationships',
    icon: 'heart-outline',
    color: THEME_TOKENS.colors.relationshipAccent,
    soft: THEME_TOKENS.colors.relationshipSoft,
  },
  CAREER: {
    label: 'Career & Apps',
    icon: 'briefcase-outline',
    color: THEME_TOKENS.colors.careerAccent,
    soft: THEME_TOKENS.colors.careerSoft,
  },
  HEALTH: {
    label: 'Health & Sleep',
    icon: 'fitness-outline',
    color: THEME_TOKENS.colors.healthAccent,
    soft: THEME_TOKENS.colors.healthSoft,
  },
  FINANCE: {
    label: 'Finance & Goals',
    icon: 'wallet-outline',
    color: THEME_TOKENS.colors.financeAccent,
    soft: THEME_TOKENS.colors.financeSoft,
  },
  PERSONAL_GROWTH: {
    label: 'Personal Growth',
    icon: 'book-outline',
    color: THEME_TOKENS.colors.growthAccent,
    soft: THEME_TOKENS.colors.growthSoft,
  },
  DAILY_OPERATIONS: {
    label: 'Daily Execution',
    icon: 'checkmark-done-outline',
    color: THEME_TOKENS.colors.primary,
    soft: THEME_TOKENS.colors.primarySoft,
  },
};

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
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <StepHeader step={3} sectionLabel="Focus Areas & Savings" />

      <View style={styles.headerBlock}>
        <Text style={styles.title}>Choose your priorities</Text>
        <Text style={styles.subtitle}>
          Select the areas MyLife OS should emphasize in your briefings and dashboard.
        </Text>
      </View>

      <View style={styles.tileGrid}>
        {LIFE_PRIORITY_OPTIONS.map((item) => {
          const active = selected.includes(item);
          const meta = PRIORITY_META[item];
          return (
            <Pressable
              key={item}
              onPress={() => togglePriority(item)}
              style={[styles.tile, active && styles.tileActive]}
            >
              <View style={styles.tileTop}>
                <View style={[styles.tileIconWell, { backgroundColor: meta.soft }]}>
                  <Ionicons name={meta.icon} size={18} color={meta.color} />
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={20}
                  color={active ? THEME_TOKENS.colors.primary : THEME_TOKENS.colors.border}
                />
              </View>
              <Text style={[styles.tileLabel, active && styles.tileLabelActive]}>
                {meta.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Card variant="elevated" style={styles.card}>
        <TextField
          label={`Monthly Savings Target (${currency})`}
          leftIcon="cash-outline"
          value={savingsDecimal}
          onChangeText={setSavingsDecimal}
          keyboardType="decimal-pad"
          helperText="Stored with exact integer minor-unit precision."
        />
      </Card>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <Button
        title="Continue to Connections"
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
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    width: '48.4%',
    backgroundColor: THEME_TOKENS.colors.surface,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  tileActive: {
    borderColor: THEME_TOKENS.colors.primary,
    borderWidth: 1.5,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
  },
  tileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileIconWell: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 14, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  tileLabelActive: { color: THEME_TOKENS.colors.primaryText },
  card: { gap: 12 },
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
