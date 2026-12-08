import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

export default function AiTabScreen() {
  return (
    <View style={styles.container}>
      <Card style={styles.card}>
        <Badge label="Gemini Free-Tier + Approval Gate" tone="growth" />
        <Text style={styles.title}>AI Personal Assistant & Approvals</Text>
        <Text style={styles.subtitle}>
          Pending Approvals Inbox (`S031`) activates in Phase 1; cross-module AI Chat (`S088`),
          Voice (`S089`), and Smart Rules (`S092`) activate in Phase 5.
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
