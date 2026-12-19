import React from 'react';
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { playFeedback } from '../platform/feedback.js';
import { SpaceBackground } from '../components/SpaceBackground.js';
import { colors, components, radii, spacing, typography, raisedGold, raised } from '../../theme.js';
import type { PackIntegrityResult } from '../storage/packIntegrity.js';
import type { PlayerProgressState } from '../storage/progressStore.js';

export interface HomeScreenProps {
  readonly progress: PlayerProgressState;
  readonly totalStars: number;
  readonly integrity: PackIntegrityResult;
  readonly onPlay: () => void;
  readonly onOpenChapters: () => void;
  readonly onOpenShop?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  progress,
  totalStars,
  integrity,
  onPlay,
  onOpenChapters,
  onOpenShop,
}) => {
  if (!integrity.ok) {
    return (
      <SpaceBackground variant="home" style={styles.root}
      >
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.errorCard} testID="pack-integrity-error">
            <Text style={styles.errorTitle}>{integrity.title}</Text>
            <Text style={styles.errorBody}>{integrity.message}</Text>
            <Text style={styles.errorCode}>{integrity.errorCode}</Text>
          </View>
        </SafeAreaView>
      </SpaceBackground>
    );
  }

  const playLabel = progress.resumeState
    ? `RESUME LEVEL ${progress.resumeState.levelId}`
    : `PLAY LEVEL ${progress.unlockedLevelId}`;

  return (
    <SpaceBackground variant="home" style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <View style={styles.coinPill} testID="coin-pill">
            <Text style={styles.coinIcon}>●</Text>
            <Text style={styles.coinText}>{progress.coins}</Text>
          </View>
          <View style={styles.starBadge}>
            <Text style={styles.starIcon}>★</Text>
            <Text style={styles.coinText}>{totalStars} / 300</Text>
          </View>
        </View>

        <ScrollView style={styles.heroScroll} contentContainerStyle={styles.heroPanel} showsVerticalScrollIndicator={false}>
          <Text style={styles.brandTitle}>ROLLING BLOCK</Text>
          <Text style={styles.subtitle}>10 CHAPTERS • 100 SOLVER-PROVEN PUZZLES</Text>

          <Pressable onPress={() => { playFeedback('tap'); onPlay(); }} style={styles.primaryButtonWrapper} testID="home-play-button">
            <LinearGradient
              colors={[colors.primaryGradient.start, colors.primaryGradient.end]}
              style={styles.primaryButton}
            >
              <Text style={styles.primaryButtonText}>{playLabel}</Text>
            </LinearGradient>
          </Pressable>

          <Pressable onPress={() => { playFeedback('tap'); onOpenChapters(); }} style={styles.secondaryButton} testID="home-chapters-button">
            <Text style={styles.secondaryButtonText}>CHAPTER MAP</Text>
          </Pressable>

          {onOpenShop ? (
            <Pressable onPress={onOpenShop} style={styles.secondaryButton} testID="home-shop-button">
              <Text style={styles.secondaryButtonText}>COSMETICS</Text>
            </Pressable>
          ) : null}
        </ScrollView>
      </SafeAreaView>
    </SpaceBackground>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  heroScroll: {
    flex: 1,
    maxWidth: 380,
  },
  safeArea: {
    flex: 1,
    padding: spacing.lg,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  coinPill: {
    ...raised,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: components.coinPill.borderRadius,
    backgroundColor: components.coinPill.backgroundColor,
    borderWidth: components.coinPill.borderWidth,
    borderColor: components.coinPill.borderColor,
    paddingVertical: components.coinPill.paddingVertical,
    paddingHorizontal: components.coinPill.paddingHorizontal,
    gap: components.coinPill.gap,
  },
  starBadge: {
    ...raised,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: components.coinPill.borderRadius,
    backgroundColor: components.coinPill.backgroundColor,
    borderWidth: components.coinPill.borderWidth,
    borderColor: components.coinPill.borderColor,
    paddingVertical: components.coinPill.paddingVertical,
    paddingHorizontal: components.coinPill.paddingHorizontal,
    gap: components.coinPill.gap,
  },
  coinIcon: {
    color: colors.coin,
    fontSize: 16,
  },
  starIcon: {
    color: colors.starFilled,
    fontSize: 16,
  },
  coinText: {
    ...typography.caption,
  },
  heroPanel: {
    ...raised,
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: components.glassPanel.borderRadius,
    padding: components.glassPanel.padding,
    gap: spacing.md,
    alignItems: 'stretch',
    marginBottom: spacing.md,
  },
  brandTitle: {
    ...typography.heading,
    fontSize: 34,
    lineHeight: 40,
    color: '#FFE3A3',
    textShadowColor: 'rgba(255,159,67,0.7)',
    textShadowRadius: 14,
    textAlign: 'left',
  },
  subtitle: {
    ...typography.caption,
    opacity: 0.85,
    textAlign: 'left',
  },
  primaryButtonWrapper: {
    width: '100%',
    borderRadius: components.primaryButton.borderRadius,
    overflow: 'hidden',
  },
  primaryButton: {
    ...raisedGold,
    paddingVertical: components.primaryButton.paddingVertical,
    paddingHorizontal: components.primaryButton.paddingHorizontal,
    borderRadius: components.primaryButton.borderRadius,
    alignItems: 'center',
  },
  primaryButtonText: {
    ...typography.button,
    color: components.primaryButton.textColor,
  },
  secondaryButton: {
    ...raised,
    width: '100%',
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: components.secondaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  secondaryButtonText: {
    ...typography.button,
    color: components.secondaryButton.textColor,
  },
  errorCard: {
    backgroundColor: components.glassPanel.backgroundColor,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: colors.destructive,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.md,
    marginTop: spacing.xl,
  },
  errorTitle: {
    ...typography.subheading,
    color: colors.destructive,
  },
  errorBody: {
    ...typography.body,
  },
  errorCode: {
    ...typography.caption,
    opacity: 0.75,
  },
});
