import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

const PLANNER_CAPABILITIES = [
  'Calendar Month, Week, and Hourly Schedule views',
  'Task Manager with recurring schedules & quick creation',
  'Document Vault expiry alerts & subscription renewals',
];

export default function PlannerTabScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Card variant="elevated" style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.iconWell}>
            <Ionicons name="calendar-outline" size={24} color={THEME_TOKENS.colors.primary} />
          </View>
          <Badge label="Phase 1 • Daily Operations" tone="primary" />
        </View>

        <Text style={styles.title}>Daily Operations & Planner</Text>
        <Text style={styles.subtitle}>
          Unified timeline connecting tasks, reminders, recurring obligations, document expiry dates,
          and subscriptions.
        </Text>

        <View style={styles.list}>
          {PLANNER_CAPABILITIES.map((item) => (
            <View key={item} style={styles.itemRow}>
              <Ionicons name="checkmark-circle-outline" size={18} color={THEME_TOKENS.colors.primary} />
              <Text style={styles.itemText}>{item}</Text>
            </View>
          ))}
        </View>
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas },
  container: { padding: 18 },
  card: { gap: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconWell: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: THEME_TOKENS.colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 21 },
  list: { gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: THEME_TOKENS.colors.surfaceSubtle },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, fontSize: 13, fontWeight: '500', color: THEME_TOKENS.colors.inkPrimary },
});
