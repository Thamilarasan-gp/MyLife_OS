import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MYLIFE_MODULES, THEME_TOKENS, TOTAL_BLUEPRINT_SCREENS } from '@mylife/shared';
import { Badge, Card } from '../../src/design-system';

const SECTION_VISUALS: Record<
  string,
  { icon: keyof typeof Ionicons.glyphMap; color: string; soft: string }
> = {
  '01': { icon: 'key-outline', color: THEME_TOKENS.colors.primary, soft: THEME_TOKENS.colors.primarySoft },
  '02': { icon: 'person-circle-outline', color: THEME_TOKENS.colors.primary, soft: THEME_TOKENS.colors.primarySoft },
  '03': { icon: 'apps-outline', color: THEME_TOKENS.colors.primary, soft: THEME_TOKENS.colors.primarySoft },
  '04': { icon: 'heart-outline', color: THEME_TOKENS.colors.relationshipAccent, soft: THEME_TOKENS.colors.relationshipSoft },
  '05': { icon: 'briefcase-outline', color: THEME_TOKENS.colors.careerAccent, soft: THEME_TOKENS.colors.careerSoft },
  '06': { icon: 'fitness-outline', color: THEME_TOKENS.colors.healthAccent, soft: THEME_TOKENS.colors.healthSoft },
  '07': { icon: 'wallet-outline', color: THEME_TOKENS.colors.financeAccent, soft: THEME_TOKENS.colors.financeSoft },
  '08': { icon: 'book-outline', color: THEME_TOKENS.colors.growthAccent, soft: THEME_TOKENS.colors.growthSoft },
  '09': { icon: 'calendar-outline', color: THEME_TOKENS.colors.primary, soft: THEME_TOKENS.colors.primarySoft },
  '10': { icon: 'sparkles-outline', color: THEME_TOKENS.colors.growthAccent, soft: THEME_TOKENS.colors.growthSoft },
  '11': { icon: 'settings-outline', color: THEME_TOKENS.colors.inkSecondary, soft: THEME_TOKENS.colors.surfaceSubtle },
};

export default function HubTabScreen() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.headerBlock}>
        <Text style={styles.heading}>Life Hub</Text>
        <Text style={styles.subheading}>
          All 11 modules ({TOTAL_BLUEPRINT_SCREENS} screens) organized cleanly under your 5-tab system.
        </Text>
      </View>

      <Card variant="elevated" padded={false} style={styles.groupedList}>
        {MYLIFE_MODULES.map((mod, index) => {
          const vis = SECTION_VISUALS[mod.section] ?? SECTION_VISUALS['01']!;
          const isLast = index === MYLIFE_MODULES.length - 1;
          return (
            <View key={mod.id}>
              <View style={styles.row}>
                <View style={[styles.iconWell, { backgroundColor: vis.soft }]}>
                  <Ionicons name={vis.icon} size={19} color={vis.color} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.modTitle}>{mod.title}</Text>
                  <Text style={styles.range}>
                    Section {mod.section} • Screens {mod.screenRange}
                  </Text>
                </View>
                <Badge
                  label={mod.phase === 0 ? 'Active' : `Phase ${mod.phase}`}
                  tone={mod.phase === 0 ? 'health' : 'neutral'}
                />
              </View>
              {!isLast ? <View style={styles.divider} /> : null}
            </View>
          );
        })}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME_TOKENS.colors.canvas },
  content: { padding: 18, gap: 14, paddingBottom: 32 },
  headerBlock: { gap: 4 },
  heading: { fontSize: 22, fontWeight: '800', color: THEME_TOKENS.colors.inkPrimary, letterSpacing: -0.4 },
  subheading: { fontSize: 13, color: THEME_TOKENS.colors.inkSecondary, lineHeight: 19 },
  groupedList: { overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: 2 },
  modTitle: { fontSize: 15, fontWeight: '700', color: THEME_TOKENS.colors.inkPrimary },
  range: { fontSize: 12, color: THEME_TOKENS.colors.inkMuted },
  divider: { height: 1, backgroundColor: THEME_TOKENS.colors.border, marginLeft: 66 },
});
