import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';

export interface StepHeaderProps {
  step: number;
  totalSteps?: number;
  sectionLabel: string;
}

/**
 * Clean iOS 17 linear step progress bar for onboarding steps 1-5.
 */
export function StepHeader({ step, totalSteps = 5, sectionLabel }: StepHeaderProps) {
  const pct = Math.max(0, Math.min(100, (step / totalSteps) * 100));

  return (
    <View style={styles.container}>
      <View style={styles.metaRow}>
        <Text style={styles.stepPill}>
          STEP {step} OF {totalSteps}
        </Text>
        <Text style={styles.sectionText}>{sectionLabel}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    marginBottom: 4,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepPill: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: THEME_TOKENS.colors.primaryText,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME_TOKENS.radii.full,
    overflow: 'hidden',
  },
  sectionText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME_TOKENS.colors.inkMuted,
  },
  track: {
    height: 6,
    borderRadius: THEME_TOKENS.radii.full,
    backgroundColor: THEME_TOKENS.colors.border,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: THEME_TOKENS.radii.full,
    backgroundColor: THEME_TOKENS.colors.primary,
  },
});
