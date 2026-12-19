import React from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SpaceBackground } from '../components/SpaceBackground.js';
import { colors, components, radii, spacing, typography, raised } from '../../theme.js';
import type { LevelData } from '../types/level.js';
import type { PlayerProgressState } from '../storage/progressStore.js';

export interface ChapterMapScreenProps {
  readonly levels: readonly LevelData[];
  readonly progress: PlayerProgressState;
  readonly onSelectChapter: (chapter: number) => void;
  readonly onBack: () => void;
}

interface ChapterCardModel {
  readonly chapter: number;
  readonly name: string;
  readonly starsEarned: number;
  readonly totalStars: number;
  readonly unlocked: boolean;
}

export const ChapterMapScreen: React.FC<ChapterMapScreenProps> = ({
  levels,
  progress,
  onSelectChapter,
  onBack,
}) => {
  const chapters: ChapterCardModel[] = [];
  for (let c = 1; c <= 10; c++) {
    const chLevels = levels.filter((lv) => lv.chapter === c);
    const name = chLevels[0]?.chapterName ?? `Chapter ${c}`;
    const starsEarned = chLevels.reduce(
      (sum, lv) => sum + (progress.levelProgress[String(lv.id)]?.stars ?? 0),
      0,
    );
    chapters.push({
      chapter: c,
      name,
      starsEarned,
      totalStars: chLevels.length * 3,
      unlocked: c <= progress.unlockedChapter,
    });
  }

  return (
    <SpaceBackground variant="map" style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Pressable onPress={onBack} style={styles.backButton} testID="chapters-back-button">
            <Text style={styles.backText}>BACK</Text>
          </Pressable>
          <Text style={styles.title}>CHAPTERS</Text>
          <View style={styles.coinPill}>
            <Text style={styles.coinText}>{progress.coins}</Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
          {chapters.map((ch) => (
            <Pressable
              key={ch.chapter}
              disabled={!ch.unlocked}
              onPress={() => onSelectChapter(ch.chapter)}
              style={[styles.card, !ch.unlocked && styles.cardLocked]}
              testID={`chapter-card-${ch.chapter}`}
            >
              <View style={styles.cardRow}>
                <Text style={styles.chapterNumber}>CHAPTER {ch.chapter}</Text>
                <Text style={styles.starCount}>
                  ★ {ch.starsEarned} / {ch.totalStars}
                </Text>
              </View>
              <Text style={styles.chapterName}>{ch.name}</Text>
              <Text style={styles.statusLabel}>{ch.unlocked ? 'UNLOCKED' : 'LOCKED'}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </SafeAreaView>
    </SpaceBackground>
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
    marginBottom: spacing.md,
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
  coinPill: {
    ...raised,
    borderRadius: components.coinPill.borderRadius,
    backgroundColor: components.coinPill.backgroundColor,
    borderWidth: components.coinPill.borderWidth,
    borderColor: components.coinPill.borderColor,
    paddingVertical: components.coinPill.paddingVertical,
    paddingHorizontal: components.coinPill.paddingHorizontal,
  },
  coinText: {
    ...typography.caption,
    color: colors.coin,
  },
  list: {
    gap: spacing.md,
    paddingBottom: spacing.xl,
  },
  card: {
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.xs,
  },
  cardLocked: {
    opacity: 0.45,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  chapterNumber: {
    ...typography.caption,
    color: colors.objects.goalAccent,
  },
  starCount: {
    ...typography.caption,
    color: colors.starFilled,
  },
  chapterName: {
    ...typography.subheading,
  },
  statusLabel: {
    ...typography.caption,
    opacity: 0.75,
  },
});
