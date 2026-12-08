import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';

export interface CardProps extends ViewProps {
  padded?: boolean;
}

export function Card({ children, padded = true, style, ...rest }: CardProps) {
  return (
    <View style={[styles.card, padded && styles.padded, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME_TOKENS.colors.surface,
    borderRadius: THEME_TOKENS.radii.lg,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  padded: {
    padding: THEME_TOKENS.spacing.lg,
  },
});
