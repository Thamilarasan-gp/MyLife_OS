import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME_TOKENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

const AI_CAPABILITIES = [
  'Pending Approvals Inbox before any external calendar or AI write',
  'Gemini Free-Tier daily briefings with automatic quota protection',
  'Interactive chat, voice assistant & cross-module automation rules',
];

export default function AiTabScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      <Card variant="elevated" style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.iconWell}>
            <Ionicons name="sparkles-outline" size={24} color={THEME_TOKENS.colors.growthAccent} />
          </View>
          <Badge label="Gemini Free-Tier + Approval Gate" tone="growth" />
        </View>

        <Text style={styles.title}>AI Personal Assistant</Text>
        <Text style={styles.subtitle}>
          PII-redacted reasoning engine connecting your daily rhythm, priorities, and human-in-the-loop
          confirmations.
        </Text>

        <View style={styles.list}>
          {AI_CAPABILITIES.map((item) => (
            <View key={item} style={styles.itemRow}>
              <Ionicons name="shield-checkmark-outline" size={18} color={THEME_TOKENS.colors.growthAccent} />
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
    backgroundColor: THEME_TOKENS.colors.growthSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.3 },
  subtitle: { fontSize: 14, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 21 },
  list: { gap: 10, paddingTop: 6, borderTopWidth: 1, borderTopColor: THEME_TOKENS.colors.surfaceSubtle },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  itemText: { flex: 1, fontSize: 13, fontWeight: '500', color: THEME_TOKENS.colors.inkPrimary },
});
