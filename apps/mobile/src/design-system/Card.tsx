import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';

export interface CardProps extends ViewProps {
  padded?: boolean;
  variant?: 'default' | 'elevated' | 'tinted';
}

export function Card({
  children,
  padded = true,
  variant = 'default',
  style,
  ...rest
}: CardProps) {
  return (
    <View
      style={[
        styles.card,
        variant === 'elevated' && styles.elevated,
        variant === 'tinted' && styles.tinted,
        padded && styles.padded,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME_TOKENS.colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    shadowColor: THEME_TOKENS.colors.inkPrimary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  elevated: {
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  tinted: {
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    borderColor: '#BFDBFE',
  },
  padded: {
    padding: 18,
  },
});
