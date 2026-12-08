import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';

export type BadgeTone = 'primary' | 'career' | 'health' | 'finance' | 'growth' | 'relationship' | 'neutral';

const TONE_MAP: Record<BadgeTone, { bg: string; text: string }> = {
  primary: { bg: THEME_TOKENS.colors.primarySoft, text: THEME_TOKENS.colors.primaryText },
  career: { bg: THEME_TOKENS.colors.careerSoft, text: THEME_TOKENS.colors.careerText },
  health: { bg: THEME_TOKENS.colors.healthSoft, text: THEME_TOKENS.colors.healthText },
  finance: { bg: THEME_TOKENS.colors.financeSoft, text: THEME_TOKENS.colors.financeText },
  growth: { bg: THEME_TOKENS.colors.growthSoft, text: THEME_TOKENS.colors.growthText },
  relationship: {
    bg: THEME_TOKENS.colors.relationshipSoft,
    text: THEME_TOKENS.colors.relationshipText,
  },
  neutral: { bg: THEME_TOKENS.colors.surfaceSubtle, text: THEME_TOKENS.colors.inkSecondary },
};

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME_TOKENS.radii.full,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
  },
});
