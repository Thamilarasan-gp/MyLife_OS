import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

export default function PlannerTabScreen() {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Badge label="Phase 1 • Section 09" tone="primary" />
        <Text style={styles.title}>Daily Operations & Planner</Text>
        <Text style={styles.subtitle}>
          Day / Week / Month / Timeline views (`S078`–`S087`), Tasks, Document Expiry, and
          Subscriptions arrive in Phase 1.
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
