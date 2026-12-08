import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, BrandLogo, Button, Card } from '../../src/design-system';

const BENEFITS = [
  {
    badge: 'Relationship Manager',
    tone: 'relationship' as const,
    icon: 'heart-outline' as const,
    accent: THEME_TOKENS.colors.relationshipAccent,
    soft: THEME_TOKENS.colors.relationshipSoft,
    title: 'Never miss important calls',
    description:
      'Set check-in cadences for family, friends, and mentors with thoughtful, timely reminders.',
  },
  {
    badge: 'Career & Email Intelligence',
    tone: 'career' as const,
    icon: 'briefcase-outline' as const,
    accent: THEME_TOKENS.colors.careerAccent,
    soft: THEME_TOKENS.colors.careerSoft,
    title: 'Catch every interview & deadline',
    description:
      'Track applications, prep checklists, and upcoming rounds with your explicit approval before calendar writes.',
  },
  {
    badge: 'Health, Finance & Growth',
    tone: 'health' as const,
    icon: 'sparkles-outline' as const,
    accent: THEME_TOKENS.colors.healthAccent,
    soft: THEME_TOKENS.colors.healthSoft,
    title: 'Daily AI Briefings that connect it all',
    description:
      'Morning 7 AM plans and 10 PM reviews unite sleep targets, budgets, habits, and daily tasks.',
  },
];

const CORE_PILLARS = [
  '11 integrated life & career modules in one clean system',
  'Sensitive actions & writes always wait for your approval',
  'Zero-cost-first architecture with encrypted local sessions',
];

export default function WelcomeScreen() {
  const router = useRouter();
  const [slide, setSlide] = useState(0);
  const current = BENEFITS[slide] ?? BENEFITS[0]!;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.topSection}>
          <BrandLogo
            size={54}
            showWordmark
            subtitle="Complete Personal Operating System"
          />

          <View style={styles.heroCopy}>
            <Text style={styles.title}>Your Life. One System.</Text>
            <Text style={styles.subtitle}>
              Unite relationships, career intelligence, health, finance, and daily execution in a
              single calm workspace.
            </Text>
          </View>
        </View>

        <Card variant="elevated" style={styles.slideCard}>
          <View style={styles.slideHeader}>
            <View style={[styles.iconWell, { backgroundColor: current.soft }]}>
              <Ionicons name={current.icon} size={24} color={current.accent} />
            </View>
            <Badge label={current.badge} tone={current.tone} />
          </View>

          <Text style={styles.slideTitle}>{current.title}</Text>
          <Text style={styles.slideBody}>{current.description}</Text>

          <View style={styles.carouselFooter}>
            <View style={styles.dotsRow}>
              {BENEFITS.map((b, idx) => (
                <Pressable
                  key={b.badge}
                  onPress={() => setSlide(idx)}
                  hitSlop={8}
                  style={[styles.dot, idx === slide && styles.dotActive]}
                />
              ))}
            </View>
            <Pressable
              onPress={() => setSlide((prev) => (prev + 1) % BENEFITS.length)}
              style={styles.nextPill}
            >
              <Text style={styles.nextPillText}>Next</Text>
              <Ionicons name="arrow-forward" size={14} color={THEME_TOKENS.colors.primaryText} />
            </Pressable>
          </View>
        </Card>

        <View style={styles.checklist}>
          {CORE_PILLARS.map((item) => (
            <View key={item} style={styles.checkRow}>
              <Ionicons name="checkmark-circle" size={18} color={THEME_TOKENS.colors.healthAccent} />
              <Text style={styles.checkText}>{item}</Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          <Button
            title="Get Started"
            iconName="arrow-forward-outline"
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
  container: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 24,
    justifyContent: 'space-between',
    gap: 20,
  },
  topSection: { gap: 18 },
  heroCopy: { gap: 8 },
  title: {
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: -0.6,
    color: THEME_TOKENS.colors.inkPrimary,
  },
  subtitle: {
    fontSize: 15,
    color: THEME_TOKENS.colors.inkSecondary,
    lineHeight: 22,
  },
  slideCard: {
    gap: 12,
  },
  slideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconWell: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slideTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: THEME_TOKENS.colors.inkPrimary,
    letterSpacing: -0.2,
  },
  slideBody: {
    fontSize: 14,
    color: THEME_TOKENS.colors.inkSecondary,
    lineHeight: 21,
  },
  carouselFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: THEME_TOKENS.colors.surfaceSubtle,
  },
  dotsRow: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME_TOKENS.colors.border },
  dotActive: { width: 24, backgroundColor: THEME_TOKENS.colors.primary },
  nextPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: THEME_TOKENS.radii.full,
  },
  nextPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: THEME_TOKENS.colors.primaryText,
  },
  checklist: {
    gap: 10,
    paddingHorizontal: 4,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  checkText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: THEME_TOKENS.colors.inkSecondary,
    lineHeight: 18,
  },
  actions: { gap: 10 },
});
