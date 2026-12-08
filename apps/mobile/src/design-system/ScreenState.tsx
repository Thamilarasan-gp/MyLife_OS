import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useNetInfo } from '@react-native-community/netinfo';
import { THEME_TOKENS } from '@mylife/shared';
import { Button } from './Button';
import { Card } from './Card';

export function OfflineBanner() {
  const netInfo = useNetInfo();
  if (netInfo.isConnected !== false) {
    return null;
  }
  return (
    <View style={styles.offlineBanner} accessibilityRole="alert">
      <Text style={styles.offlineText}>
        Offline mode — showing cached data. Changes will sync when reconnected.
      </Text>
    </View>
  );
}

export interface ScreenStateProps {
  loading?: boolean;
  error?: string | null;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptySubtitle?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onRetry?: () => void;
  children: React.ReactNode;
}

export function ScreenState({
  loading = false,
  error = null,
  isEmpty = false,
  emptyTitle = 'Nothing here yet',
  emptySubtitle = 'Add your first item to get started.',
  emptyActionLabel,
  onEmptyAction,
  onRetry,
  children,
}: ScreenStateProps) {
  if (loading) {
    return (
      <View style={styles.centered} testID="screen-loading">
        <ActivityIndicator size="large" color={THEME_TOKENS.colors.primary} />
        <Text style={styles.muted}>Loading...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <Card style={styles.stateCard} testID="screen-error">
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.muted}>{error}</Text>
        {onRetry ? <Button title="Try Again" onPress={onRetry} variant="secondary" /> : null}
      </Card>
    );
  }

  if (isEmpty) {
    return (
      <Card style={styles.stateCard} testID="screen-empty">
        <Text style={styles.emptyTitle}>{emptyTitle}</Text>
        <Text style={styles.muted}>{emptySubtitle}</Text>
        {emptyActionLabel && onEmptyAction ? (
          <Button title={emptyActionLabel} onPress={onEmptyAction} />
        ) : null}
      </Card>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  offlineBanner: {
    backgroundColor: THEME_TOKENS.colors.financeSoft,
    borderBottomWidth: 1,
    borderBottomColor: THEME_TOKENS.colors.financeAccent,
    paddingHorizontal: THEME_TOKENS.spacing.lg,
    paddingVertical: THEME_TOKENS.spacing.sm,
  },
  offlineText: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME_TOKENS.colors.financeText,
  },
  centered: {
    padding: THEME_TOKENS.spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: THEME_TOKENS.spacing.md,
  },
  stateCard: {
    margin: THEME_TOKENS.spacing.lg,
    gap: THEME_TOKENS.spacing.md,
    alignItems: 'flex-start',
  },
  errorTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME_TOKENS.colors.danger,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: THEME_TOKENS.colors.inkPrimary,
  },
  muted: {
    fontSize: 14,
    color: THEME_TOKENS.colors.inkSecondary,
  },
});
