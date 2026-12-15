import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors, components, radii, spacing, typography } from '../../theme.js';
import type { LevelData } from '../types/level.js';
import type { LevelProgressEntry } from '../storage/progressStore.js';

export interface LevelPreviewSheetProps {
  readonly visible: boolean;
  readonly level: LevelData | null;
  readonly progressEntry: LevelProgressEntry | undefined;
  readonly onPlay: (level: LevelData) => void;
  readonly onClose: () => void;
}

export const LevelPreviewSheet: React.FC<LevelPreviewSheetProps> = ({
  visible,
  level,
  progressEntry,
  onPlay,
  onClose,
}) => {
  if (!level) {
    return null;
  }

  const earnedStars = progressEntry?.stars ?? 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} testID="level-preview-sheet">
          <Text style={styles.chapterTag}>
            CHAPTER {level.chapter} • {level.chapterName}
          </Text>
          <Text style={styles.levelTitle}>LEVEL {level.name}</Text>

          <View style={styles.starRow}>
            {[1, 2, 3].map((idx) => (
              <Text
                key={idx}
                style={[
                  styles.star,
                  {
                    color:
                      idx <= earnedStars
                        ? components.starRow.filledColor
                        : components.starRow.emptyColor,
                  },
                ]}
              >
                ★
              </Text>
            ))}
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>PAR</Text>
              <Text style={styles.statValue}>{level.par}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>BEST</Text>
              <Text style={styles.statValue}>{progressEntry ? progressEntry.bestMoves : '—'}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>BOARD</Text>
              <Text style={styles.statValue}>
                {level.w}×{level.h}
              </Text>
            </View>
          </View>

          {level.mechanics.length > 0 ? (
            <View style={styles.mechanicsRow}>
              {level.mechanics.map((mech) => (
                <View key={mech} style={styles.mechanicChip}>
                  <Text style={styles.mechanicText}>{mech}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <Pressable
            onPress={() => onPlay(level)}
            style={styles.playButtonWrapper}
            testID="preview-play-button"
          >
            <LinearGradient
              colors={[colors.primaryGradient.start, colors.primaryGradient.end]}
              style={styles.playButton}
            >
              <Text style={styles.playButtonText}>PLAY</Text>
            </LinearGradient>
          </Pressable>

          <Pressable onPress={onClose} style={styles.closeButton} testID="preview-close-button">
            <Text style={styles.closeButtonText}>CANCEL</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    padding: spacing.md,
  },
  sheet: {
    backgroundColor: colors.backgroundTop,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.md,
    alignItems: 'center',
  },
  chapterTag: {
    ...typography.caption,
    color: colors.objects.goalAccent,
  },
  levelTitle: {
    ...typography.heading,
  },
  starRow: {
    flexDirection: 'row',
    gap: components.starRow.gap,
  },
  star: {
    fontSize: components.starRow.starSize,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
  },
  statBox: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  statLabel: {
    ...typography.caption,
    opacity: 0.75,
  },
  statValue: {
    ...typography.subheading,
  },
  mechanicsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    justifyContent: 'center',
  },
  mechanicChip: {
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: 1,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.pill,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
  },
  mechanicText: {
    ...typography.caption,
  },
  playButtonWrapper: {
    width: '100%',
    borderRadius: components.primaryButton.borderRadius,
    overflow: 'hidden',
  },
  playButton: {
    paddingVertical: components.primaryButton.paddingVertical,
    paddingHorizontal: components.primaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  playButtonText: {
    ...typography.button,
    color: components.primaryButton.textColor,
  },
  closeButton: {
    width: '100%',
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: components.secondaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  closeButtonText: {
    ...typography.button,
    color: components.secondaryButton.textColor,
  },
});
