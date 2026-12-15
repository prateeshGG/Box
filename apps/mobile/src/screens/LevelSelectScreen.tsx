import React from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, components, radii, spacing, typography } from '../../theme.js';
import type { LevelData } from '../types/level.js';
import type { PlayerProgressState } from '../storage/progressStore.js';

export interface LevelSelectScreenProps {
  readonly chapter: number;
  readonly levels: readonly LevelData[];
  readonly progress: PlayerProgressState;
  readonly onSelectLevel: (level: LevelData) => void;
  readonly onBack: () => void;
}

export const LevelSelectScreen: React.FC<LevelSelectScreenProps> = ({
  chapter,
  levels,
  progress,
  onSelectLevel,
  onBack,
}) => {
  const chapterLevels = levels.filter((lv) => lv.chapter === chapter);
  const chapterTitle = chapterLevels[0]?.chapterName ?? `Chapter ${chapter}`;

  return (
    <LinearGradient
      colors={[colors.backgroundGradient.start, colors.backgroundGradient.end]}
      style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={onBack} style={styles.backButton} testID="level-select-back">
            <Text style={styles.backText}>CHAPTERS</Text>
          </Pressable>
          <Text style={styles.title}>{chapterTitle}</Text>
          <View style={styles.spacer} />
        </View>

        <ScrollView contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
          {chapterLevels.map((lv) => {
            const unlocked = lv.id <= progress.unlockedLevelId;
            const record = progress.levelProgress[String(lv.id)];
            const stars = record?.stars ?? 0;

            return (
              <Pressable
                key={lv.id}
                disabled={!unlocked}
                onPress={() => onSelectLevel(lv)}
                style={[styles.tile, !unlocked && styles.tileLocked]}
                testID={`level-tile-${lv.id}`}
              >
                <Text style={styles.levelLabel}>{lv.name}</Text>
                <Text style={styles.parText}>PAR {lv.par}</Text>
                <View style={styles.starRow}>
                  {[1, 2, 3].map((idx) => (
                    <Text
                      key={idx}
                      style={[
                        styles.star,
                        { color: idx <= stars ? components.starRow.filledColor : components.starRow.emptyColor },
                      ]}
                    >
                      ★
                    </Text>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    padding: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.lg,
  },
  backButton: {
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  backText: {
    ...typography.caption,
  },
  title: {
    ...typography.subheading,
  },
  spacer: {
    width: 72,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    justifyContent: 'space-between',
    paddingBottom: spacing.xl,
  },
  tile: {
    width: '47%',
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
  },
  tileLocked: {
    opacity: 0.4,
  },
  levelLabel: {
    ...typography.heading,
  },
  parText: {
    ...typography.caption,
    opacity: 0.8,
  },
  starRow: {
    flexDirection: 'row',
    gap: components.starRow.gap,
  },
  star: {
    fontSize: 20,
  },
});
