import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { THEME_TOKENS } from '@mylife/shared';

export interface BrandLogoProps {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}

/**
 * Isometric hexagon/cube OS monogram matching the MyLife_OS blueprint identity.
 */
export function BrandLogo({ size = 56, showWordmark = false, subtitle }: BrandLogoProps) {
  return (
    <View style={styles.wrapper}>
      <View style={[styles.iconBox, { width: size, height: size, borderRadius: size * 0.28 }]}>
        <Svg width={size * 0.72} height={size * 0.72} viewBox="0 0 64 64">
          {/* Top face */}
          <Polygon
            points="32,6 56,19 32,32 8,19"
            fill={THEME_TOKENS.colors.careerAccent}
          />
          {/* Left face */}
          <Polygon
            points="8,19 32,32 32,58 8,45"
            fill={THEME_TOKENS.colors.inkPrimary}
          />
          {/* Right face */}
          <Polygon
            points="56,19 56,45 32,58 32,32"
            fill={THEME_TOKENS.colors.primary}
          />
          {/* Crisp OS inner circuit lines */}
          <Path
            d="M32 6 L32 32 M8 19 L32 32 L56 19 M20 35 L20 44 M44 35 L44 44"
            stroke="#FFFFFF"
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </View>

      {showWordmark ? (
        <View style={styles.wordmarkCol}>
          <Text style={styles.wordmark}>MY LIFE OS</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBox: {
    backgroundColor: THEME_TOKENS.colors.surface,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: THEME_TOKENS.colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 3,
  },
  wordmarkCol: {
    gap: 2,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: THEME_TOKENS.colors.inkPrimary,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: THEME_TOKENS.colors.inkMuted,
  },
});
