import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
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
      <Ionicons name="cloud-offline-outline" size={16} color={THEME_TOKENS.colors.financeText} />
      <Text style={styles.offlineText}>
        Offline mode — showing cached data. Changes sync when reconnected.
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
        <View style={styles.loadingPill}>
          <ActivityIndicator size="small" color={THEME_TOKENS.colors.primary} />
          <Text style={styles.loadingText}>Syncing your system...</Text>
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <Card style={styles.stateCard} testID="screen-error">
        <View style={[styles.iconWell, styles.errorWell]}>
          <Ionicons name="alert-circle-outline" size={24} color={THEME_TOKENS.colors.danger} />
        </View>
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.muted}>{error}</Text>
        {onRetry ? (
          <Button
            title="Try Again"
            iconName="refresh-outline"
            onPress={onRetry}
            variant="secondary"
          />
        ) : null}
      </Card>
    );
  }

  if (isEmpty) {
    return (
      <Card style={styles.stateCard} testID="screen-empty">
        <View style={[styles.iconWell, styles.emptyWell]}>
          <Ionicons name="albums-outline" size={24} color={THEME_TOKENS.colors.primary} />
        </View>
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME_TOKENS.colors.financeSoft,
    borderBottomWidth: 1,
    borderBottomColor: THEME_TOKENS.colors.financeAccent,
    paddingHorizontal: THEME_TOKENS.spacing.lg,
    paddingVertical: 10,
  },
  offlineText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: THEME_TOKENS.colors.financeText,
  },
  centered: {
    padding: THEME_TOKENS.spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: THEME_TOKENS.colors.surface,
    borderWidth: 1,
    borderColor: THEME_TOKENS.colors.border,
    borderRadius: THEME_TOKENS.radii.full,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME_TOKENS.colors.inkSecondary,
  },
  stateCard: {
    marginVertical: THEME_TOKENS.spacing.md,
    alignItems: 'center',
    gap: 10,
  },
  iconWell: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorWell: {
    backgroundColor: THEME_TOKENS.colors.dangerSoft,
  },
  emptyWell: {
    backgroundColor: THEME_TOKENS.colors.primarySoft,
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
    textAlign: 'center',
    lineHeight: 20,
  },
});
