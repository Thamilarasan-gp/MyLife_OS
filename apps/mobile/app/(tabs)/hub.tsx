import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { MYLIFE_MODULES, THEME_TOKENS, TOTAL_BLUEPRINT_SCREENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

export default function HubTabScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.heading}>Life Hub ({TOTAL_BLUEPRINT_SCREENS}-Screen Ecosystem)</Text>
      <Text style={styles.subheading}>
        All 11 MyLife OS modules organized cleanly under the 5-tab architecture.
      </Text>
      <View style={styles.list}>
        {MYLIFE_MODULES.map((mod) => (
          <Card key={mod.id} style={styles.modCard}>
            <View style={styles.row}>
              <View style={styles.info}>
                <Text style={styles.modTitle}>
                  {mod.section}. {mod.title}
                </Text>
                <Text style={styles.range}>Screens {mod.screenRange}</Text>
              </View>
              <Badge
                label={mod.phase === 0 ? 'Phase 0 Ready' : `Phase ${mod.phase}`}
                tone={mod.phase === 0 ? 'health' : 'neutral'}
              />
            </View>
          </Card>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 20, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  subheading: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary },
  list: { gap: 10 },
  modCard: { padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  info: { flex: 1, gap: 2 },
  modTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  range: { fontSize: 12, color: THEME_TOKENS.colors.inkMuted },
});
