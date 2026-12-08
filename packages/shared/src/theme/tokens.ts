/**
 * MyLife_OS Design System Tokens (iOS 17 Blueprint + WCAG AA Contrast Safe Text Pairs)
 */
export const THEME_TOKENS = {
  colors: {
    canvas: '#F8FAFC',
    surface: '#FFFFFF',
    surfaceSubtle: '#F1F5F9',
    border: '#E2E8F0',
    inkPrimary: '#0F172A',
    inkSecondary: '#475569',
    inkMuted: '#64748B',
    primary: '#2563EB',
    primaryText: '#1D4ED8',
    primarySoft: '#EFF6FF',

    // Module accents: vibrant fills/icons + WCAG AA (>=4.5:1) text on white
    careerAccent: '#0EA5E9',
    careerText: '#0369A1',
    careerSoft: '#F0F9FF',

    healthAccent: '#10B981',
    healthText: '#047857',
    healthSoft: '#ECFDF5',

    financeAccent: '#F59E0B',
    financeText: '#B45309',
    financeSoft: '#FFFBEB',

    growthAccent: '#8B5CF6',
    growthText: '#6D28D9',
    growthSoft: '#F5F3FF',

    relationshipAccent: '#F43F5E',
    relationshipText: '#BE123C',
    relationshipSoft: '#FFF1F2',

    danger: '#DC2626',
    dangerSoft: '#FEF2F2',
  },
  radii: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    full: 9999,
  },
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    xxl: 32,
  },
} as const;
