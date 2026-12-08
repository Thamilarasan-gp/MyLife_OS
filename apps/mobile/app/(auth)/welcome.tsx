import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Button, Card } from '../../src/design-system';

const BENEFITS = [
  {
    badge: 'Relationship Manager',
    tone: 'relationship' as const,
    title: 'Never miss important calls',
    description:
      'Set check-in cadences for Appa, Amma, siblings, friends, and mentors with gentle reminders.',
  },
  {
    badge: 'Career & Email Intelligence',
    tone: 'career' as const,
    title: 'Catch every interview & assessment',
    description:
      'Track applications, prep checklists, and upcoming deadlines with explicit approval before calendar writes.',
  },
  {
    badge: 'Health, Finance & Growth',
    tone: 'health' as const,
    title: 'Your Life. One System.',
    description:
      'Morning 7 AM briefings and 10 PM reviews connect sleep, budgets, habits, and daily tasks.',
  },
];

export default function WelcomeScreen() {
  const router = useRouter();
  const [slide, setSlide] = useState(0);
  const current = BENEFITS[slide] ?? BENEFITS[0]!;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.hero}>
          <Badge label="MY LIFE OS" tone="primary" />
          <Text style={styles.title}>Your Life. One System.</Text>
          <Text style={styles.subtitle}>
            A personal operating system for relationships, career, health, finance, learning, and
            daily execution.
          </Text>
        </View>

        <Card style={styles.slideCard}>
          <Badge label={current.badge} tone={current.tone} />
          <Text style={styles.slideTitle}>{current.title}</Text>
          <Text style={styles.slideBody}>{current.description}</Text>

          <View style={styles.dotsRow}>
            {BENEFITS.map((b, idx) => (
              <View
                key={b.badge}
                style={[styles.dot, idx === slide && styles.dotActive]}
              />
            ))}
          </View>

          <Button
            title={slide < BENEFITS.length - 1 ? 'Next Benefit' : 'Restart Tour'}
            variant="secondary"
            onPress={() => setSlide((prev) => (prev + 1) % BENEFITS.length)}
          />
        </Card>

        <View style={styles.actions}>
          <Button
            title="Get Started"
            onPress={() => router.push('/(auth)/sign-up')}
            testID="welcome-get-started"
          />
          <Button
            title="I Already Have an Account"
            variant="secondary"
            onPress={() => router.push('/(auth)/sign-in')}
            testID="welcome-sign-in"
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas },
  container: { flexGrow: 1, padding: 24, justifyContent: 'space-between', gap: 24 },
  hero: { gap: 10, marginTop: 12 },
  title: { fontSize: 30, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 15, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 22 },
  slideCard: { gap: 12 },
  slideTitle: { fontSize: 20, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  slideBody: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 21 },
  dotsRow: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_TOKENS.colors.border },
  dotActive: { width: 22, backgroundColor: THEME_TOKENS.colors.primary },
  actions: { gap: 12 },
});
