import React, { useState } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AI_TONE_OPTIONS, THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card } from '../../src/design-system';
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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Privacy & AI Consent (`S019`–`S021`)</Text>
      <Text style={styles.subtitle}>
        Sensitive actions always wait for your approval. Raw identifiers are redacted before Gemini
        calls.
      </Text>

      <Card style={styles.card}>
        <Badge label="Zero-Cost Gemini Free-Tier Disclosure" tone="finance" />
        <Text style={styles.disclosure}>
          Finance and Health AI insights are OFF by default. Under Gemini free-tier terms, only
          explicitly permitted, PII-redacted summaries are sent.
        </Text>

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Allow Career Email Classification</Text>
          <Switch value={aiAllowEmail} onValueChange={setAiAllowEmail} testID="toggle-ai-email" />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Allow Finance AI Summaries</Text>
          <Switch
            value={aiAllowFinance}
            onValueChange={setAiAllowFinance}
            testID="toggle-ai-finance"
          />
        </View>
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Allow Health Trend Insights</Text>
          <Switch value={aiAllowHealth} onValueChange={setAiAllowHealth} testID="toggle-ai-health" />
        </View>
      </Card>

      <Card style={styles.card}>
        <Text style={styles.sectionTitle}>AI Briefing Tone (`S020`)</Text>
        <View style={styles.toneRow}>
          {AI_TONE_OPTIONS.map((t) => (
            <Button
              key={t}
              title={t}
              variant={aiTone === t ? 'primary' : 'secondary'}
              onPress={() => setAiTone(t)}
              style={styles.toneBtn}
            />
          ))}
        </View>
      </Card>

      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        title="Finish Setup & Launch MyLife OS"
        onPress={() => void handleComplete()}
        loading={loading}
        testID="onboarding-finish"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  title: { fontSize: 22, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
  card: { gap: 12 },
  disclosure: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 19 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  switchLabel: { fontSize: 14, fontWeight: '600', color: THEME_TOKENS.colors.inkPrimary, flex: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  toneRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toneBtn: { minHeight: 38, paddingHorizontal: 14 },
  error: { color: THEME_TOKENS.colors.danger, fontSize: 13, fontWeight: '600' },
});
