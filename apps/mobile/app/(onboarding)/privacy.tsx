import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { AI_TONE_OPTIONS, THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card, StepHeader } from '../../src/design-system';
import { ApiClientError, apiRequest } from '../../src/services/apiClient';
import { useSessionStore } from '../../src/stores/sessionStore';

type AiTone = (typeof AI_TONE_OPTIONS)[number];

export default function OnboardingPrivacyScreen() {
  const router = useRouter();
  const user = useSessionStore((s) => s.user);
  const setUser = useSessionStore((s) => s.setUser);

  const [aiAllowEmail, setAiAllowEmail] = useState(true);
  const [aiAllowFinance, setAiAllowFinance] = useState(false);
  const [aiAllowHealth, setAiAllowHealth] = useState(false);
  const [aiTone, setAiTone] = useState<AiTone>('COACHING');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleComplete = async () => {
    setError(null);
    setLoading(true);
    try {
      await apiRequest('/onboarding/privacy', {
        method: 'PUT',
        body: { aiAllowEmail, aiAllowFinance, aiAllowHealth, aiTone },
      });
      await apiRequest('/onboarding/complete', { method: 'POST' });
      if (user) {
        setUser({ ...user, onboardingCompleted: true });
      }
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to complete onboarding');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <StepHeader step={5} sectionLabel="Privacy & AI Control" />

      <View style={styles.headerBlock}>
        <Text style={styles.title}>Privacy & AI controls</Text>
        <Text style={styles.subtitle}>
          Sensitive writes wait for your explicit approval. Personal identifiers are redacted before AI calls.
        </Text>
      </View>

      <Card variant="tinted" style={styles.disclosureCard}>
        <View style={styles.disclosureTop}>
          <Ionicons name="shield-checkmark" size={20} color={THEME_TOKENS.colors.primaryText} />
          <Badge label="Gemini Free-Tier Privacy Guard" tone="primary" />
        </View>
        <Text style={styles.disclosureText}>
          Finance and Health insights are OFF by default. Only explicitly opted-in, PII-redacted summaries leave your workspace.
        </Text>
      </Card>

      <Card variant="elevated" padded={false} style={styles.groupedCard}>
        <View style={styles.switchRow}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.careerSoft }]}>
            <Ionicons name="mail-outline" size={18} color={THEME_TOKENS.colors.careerAccent} />
          </View>
          <View style={styles.switchTextCol}>
            <Text style={styles.switchLabel}>Career Email Classification</Text>
            <Text style={styles.switchSub}>Tag interview invites & deadlines</Text>
          </View>
          <Switch
            value={aiAllowEmail}
            onValueChange={setAiAllowEmail}
            trackColor={{ false: '#CBD5E1', true: THEME_TOKENS.colors.primary }}
            thumbColor="#FFFFFF"
            testID="toggle-ai-email"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.switchRow}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.financeSoft }]}>
            <Ionicons name="wallet-outline" size={18} color={THEME_TOKENS.colors.financeAccent} />
          </View>
          <View style={styles.switchTextCol}>
            <Text style={styles.switchLabel}>Finance AI Summaries</Text>
            <Text style={styles.switchSub}>Opt-in budget pattern insights</Text>
          </View>
          <Switch
            value={aiAllowFinance}
            onValueChange={setAiAllowFinance}
            trackColor={{ false: '#CBD5E1', true: THEME_TOKENS.colors.primary }}
            thumbColor="#FFFFFF"
            testID="toggle-ai-finance"
          />
        </View>

        <View style={styles.divider} />

        <View style={styles.switchRow}>
          <View style={[styles.iconWell, { backgroundColor: THEME_TOKENS.colors.healthSoft }]}>
            <Ionicons name="fitness-outline" size={18} color={THEME_TOKENS.colors.healthAccent} />
          </View>
          <View style={styles.switchTextCol}>
            <Text style={styles.switchLabel}>Health Trend Insights</Text>
            <Text style={styles.switchSub}>Opt-in sleep & steps coaching</Text>
          </View>
          <Switch
            value={aiAllowHealth}
            onValueChange={setAiAllowHealth}
            trackColor={{ false: '#CBD5E1', true: THEME_TOKENS.colors.primary }}
            thumbColor="#FFFFFF"
            testID="toggle-ai-health"
          />
        </View>
      </Card>

      <Card variant="elevated" style={styles.toneCard}>
        <Text style={styles.sectionTitle}>AI Briefing Tone</Text>
        <View style={styles.segmentedBar}>
          {AI_TONE_OPTIONS.map((t) => {
            const active = aiTone === t;
            return (
              <Pressable
                key={t}
                onPress={() => setAiTone(t)}
                style={[styles.segment, active && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {t.charAt(0) + t.slice(1).toLowerCase()}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={16} color={THEME_TOKENS.colors.danger} />
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : null}

      <Button
        title="Finish Setup & Launch MyLife OS"
        iconName="checkmark-circle-outline"
        onPress={() => void handleComplete()}
        loading={loading}
        testID="onboarding-finish"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16, paddingBottom: 32 },
  headerBlock: { gap: 4 },
  title: { fontSize: 25, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.4 },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  disclosureCard: { gap: 8, padding: 14 },
  disclosureTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disclosureText: { fontSize: 13, color: THEME_TOKENS.colors.inkPrimary, lineHeight: 19 },
  groupedCard: { overflow: 'hidden' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchTextCol: { flex: 1, gap: 2 },
  switchLabel: { fontSize: 14, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  switchSub: { fontSize: 12, color: THEME_TOKENS.colors.inkMuted },
  divider: { height: 1, backgroundColor: THEME_TOKENS.colors.border, marginLeft: 66 },
  toneCard: { gap: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  segmentedBar: {
    flexDirection: 'row',
    backgroundColor: THEME_TOKENS.colors.surfaceSubtle,
    padding: 4,
    borderRadius: 12,
    gap: 4,
  },
  segment: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentActive: {
    backgroundColor: THEME_TOKENS.colors.surface,
    shadowColor: THEME_TOKENS.colors.inkPrimary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: { fontSize: 13, fontWeight: '600', color: THEME_TOKENS.colors.inkSecondary },
  segmentTextActive: { color: THEME_TOKENS.colors.primaryText, fontWeight: '700' },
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
