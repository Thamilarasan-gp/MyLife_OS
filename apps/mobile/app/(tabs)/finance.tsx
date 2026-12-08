import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

export default function FinanceTabScreen() {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Badge label="Phase 2 • Section 07" tone="finance" />
        <Text style={styles.title}>Finance Manager</Text>
        <Text style={styles.subtitle}>
          Income, Expenses, Monthly Budgets, Savings Rings, Investments, and Loans (`S060`–`S069`)
          with minor-unit BigInt precision arrive in Phase 2.
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas, padding: 16 },
  card: { gap: 10 },
  title: { fontSize: 18, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 20 },
});
