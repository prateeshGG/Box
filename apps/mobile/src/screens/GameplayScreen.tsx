import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { MoveChar } from '@blockgame/core';
import { colors, components, radii, spacing, typography } from '../../theme.js';
import {
  GameController,
  type GameSnapshot,
  type ResumePayload,
} from '../game/gameController.js';
import { getHint, type HintResponse } from '../game/hintService.js';
import { BoardView } from '../renderer/BoardView.js';
import { crumb } from '../diagnostics.js';
import { playFeedback } from '../platform/feedback.js';
import { feedbackForMove } from '../platform/feedbackMap.js';
import type { HintTier, LevelData } from '../types/level.js';

export interface GameplayScreenProps {
  readonly level: LevelData;
  readonly initialResume?: ResumePayload | null;
  readonly onLevelComplete: (levelId: number, moves: number, stars: 0 | 1 | 2 | 3) => void;
  readonly onSaveResume: (payload: ResumePayload | null) => void;
  readonly onNextLevel?: () => void;
  readonly onExit: () => void;
}

export const GameplayScreen: React.FC<GameplayScreenProps> = ({
  level,
  initialResume,
  onLevelComplete,
  onSaveResume,
  onNextLevel,
  onExit,
}) => {
  const controller = useMemo(() => {
    crumb('play: creating controller for level ' + level.id);
    const ctrl = new GameController(level);
    if (initialResume && initialResume.levelId === level.id) {
      ctrl.restoreFromResume(initialResume);
    }
    return ctrl;
  }, [level, initialResume]);

  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => controller.getSnapshot());
  const [activeHint, setActiveHint] = useState<HintResponse | null>(null);
  const [hintPanelOpen, setHintPanelOpen] = useState<boolean>(false);
  const [paused, setPaused] = useState<boolean>(false);

  const handleMove = (move: MoveChar): void => {
    if (paused) return;
    const outcome = controller.move(move);
    setSnapshot(outcome.snapshot);
    setActiveHint(null);
    if (outcome.accepted) {
      const heavy = (cell: number): boolean =>
        (level.switches ?? []).some((sw) => sw.y * level.w + sw.x === cell && sw.type === 'heavy');
      feedbackForMove(outcome.resultCode, outcome.events, heavy).forEach((k) => playFeedback(k));
    }
    if (outcome.snapshot.status === 'won') {
      if (outcome.snapshot.stars > 0) setTimeout(() => playFeedback('star'), 650);
      onSaveResume(null);
      onLevelComplete(level.id, outcome.snapshot.moveCount, outcome.snapshot.stars);
    } else if (outcome.snapshot.status === 'playing') {
      onSaveResume(controller.exportResumePayload());
    }
  };

  const handleUndo = (): void => {
    playFeedback('tap');
    const next = controller.undo();
    setSnapshot(next);
    setActiveHint(null);
    onSaveResume(controller.exportResumePayload());
  };

  const handleRestart = (): void => {
    playFeedback('tap');
    const next = controller.restart();
    setSnapshot(next);
    setActiveHint(null);
    setPaused(false);
    onSaveResume(null);
  };

  const handleRequestHint = (tier: HintTier): void => {
    playFeedback('hint');
    const response = getHint(controller.compiled, snapshot.state, tier);
    setActiveHint(response);
    setHintPanelOpen(false);
  };

  return (
    <LinearGradient
      colors={[colors.backgroundGradient.start, colors.backgroundGradient.end]}
      style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Top HUD (D01-D08) */}
        <View style={styles.hudBar}>
          <Pressable onPress={() => setPaused(true)} style={styles.hudButton} testID="hud-pause">
            <Text style={styles.hudButtonText}>PAUSE</Text>
          </Pressable>

          <View style={styles.hudCenter}>
            <Text style={styles.levelName}>LEVEL {level.name}</Text>
            <Text style={styles.moveCounter}>
              MOVES {snapshot.moveCount} / PAR {level.par}
            </Text>
          </View>

          <Pressable
            onPress={() => setHintPanelOpen(true)}
            style={styles.hudButton}
            testID="hud-hint"
          >
            <Text style={styles.hudButtonText}>HINT</Text>
          </Pressable>
        </View>

        {/* Dead-end banner (D07/D08) */}
        {activeHint && activeHint.status === 'dead' ? (
          <View style={styles.deadBanner} testID="dead-end-banner">
            <Text style={styles.deadBannerText}>{activeHint.message}</Text>
          </View>
        ) : null}

        {/* 3D Isometric Board */}
        <View style={styles.boardContainer}>
          <BoardView
            compiledLevel={controller.compiled}
            state={snapshot.state}
            hintOverlay={activeHint}
            onSwipeMove={handleMove}
          />
        </View>

        {/* Bottom Controls */}
        <View style={styles.controlsBar}>
          <Pressable
            onPress={handleUndo}
            disabled={!snapshot.canUndo}
            style={[styles.secondaryButton, !snapshot.canUndo && styles.disabledButton]}
            testID="control-undo"
          >
            <Text style={styles.secondaryButtonText}>UNDO</Text>
          </Pressable>

          {snapshot.canSwap ? (
            <Pressable
              onPress={() => handleMove('S')}
              style={styles.swapButton}
              testID="control-swap"
            >
              <Text style={styles.secondaryButtonText}>SWAP CUBE</Text>
            </Pressable>
          ) : null}

          <Pressable onPress={handleRestart} style={styles.secondaryButton} testID="control-restart">
            <Text style={styles.secondaryButtonText}>RESTART</Text>
          </Pressable>
        </View>

        {/* Hint Panel Modal (E04) */}
        <Modal
          visible={hintPanelOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setHintPanelOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard} testID="hint-panel-modal">
              <Text style={styles.modalTitle}>EXACT SOLVER HINTS</Text>
              <Pressable
                onPress={() => handleRequestHint('next_move')}
                style={styles.modalAction}
              >
                <Text style={styles.secondaryButtonText}>TIER 1 • NEXT MOVE</Text>
              </Pressable>
              <Pressable
                onPress={() => handleRequestHint('next_3_moves')}
                style={styles.modalAction}
              >
                <Text style={styles.secondaryButtonText}>TIER 2 • NEXT 3 MOVES</Text>
              </Pressable>
              <Pressable
                onPress={() => handleRequestHint('full_solution')}
                style={styles.modalAction}
              >
                <Text style={styles.secondaryButtonText}>TIER 3 • FULL SOLUTION</Text>
              </Pressable>
              <Pressable onPress={() => setHintPanelOpen(false)} style={styles.destructiveButton}>
                <Text style={styles.secondaryButtonText}>CLOSE</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Pause Modal (E01) */}
        <Modal visible={paused} transparent animationType="fade" onRequestClose={() => setPaused(false)}>
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard} testID="pause-modal">
              <Text style={styles.modalTitle}>PAUSED</Text>
              <Pressable onPress={() => setPaused(false)} style={styles.primaryWrapper}>
                <LinearGradient
                  colors={[colors.primaryGradient.start, colors.primaryGradient.end]}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>RESUME</Text>
                </LinearGradient>
              </Pressable>
              <Pressable onPress={handleRestart} style={styles.modalAction}>
                <Text style={styles.secondaryButtonText}>RESTART</Text>
              </Pressable>
              <Pressable onPress={onExit} style={styles.destructiveButton}>
                <Text style={styles.secondaryButtonText}>EXIT TO MAP</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Fallen Modal (E09) */}
        <Modal visible={snapshot.status === 'fallen'} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard} testID="failed-modal">
              <Text style={styles.modalTitle}>FELL OFF THE BOARD</Text>
              <Pressable onPress={handleUndo} style={styles.primaryWrapper}>
                <LinearGradient
                  colors={[colors.primaryGradient.start, colors.primaryGradient.end]}
                  style={styles.primaryButton}
                >
                  <Text style={styles.primaryButtonText}>UNDO LAST MOVE</Text>
                </LinearGradient>
              </Pressable>
              <Pressable onPress={handleRestart} style={styles.destructiveButton}>
                <Text style={styles.secondaryButtonText}>RESTART LEVEL</Text>
              </Pressable>
            </View>
          </View>
        </Modal>

        {/* Level Complete Modal (E10/E11) */}
        <Modal visible={snapshot.status === 'won'} transparent animationType="fade">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard} testID="complete-modal">
              <Text style={styles.modalTitle}>LEVEL COMPLETE</Text>
              <View style={styles.starRow}>
                {[1, 2, 3].map((idx) => (
                  <Text
                    key={idx}
                    style={[
                      styles.star,
                      {
                        color:
                          idx <= snapshot.stars
                            ? components.starRow.filledColor
                            : components.starRow.emptyColor,
                      },
                    ]}
                  >
                    ★
                  </Text>
                ))}
              </View>
              <Text style={styles.moveCounter}>
                {snapshot.moveCount} MOVES • PAR {level.par}
              </Text>
              {onNextLevel ? (
                <Pressable onPress={onNextLevel} style={styles.primaryWrapper}>
                  <LinearGradient
                    colors={[colors.primaryGradient.start, colors.primaryGradient.end]}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>NEXT LEVEL</Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
              <Pressable onPress={handleRestart} style={styles.modalAction}>
                <Text style={styles.secondaryButtonText}>REPLAY</Text>
              </Pressable>
              <Pressable onPress={onExit} style={styles.modalAction}>
                <Text style={styles.secondaryButtonText}>LEVEL SELECT</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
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
    gap: spacing.sm,
  },
  hudBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hudCenter: {
    alignItems: 'center',
  },
  levelName: {
    ...typography.subheading,
  },
  moveCounter: {
    ...typography.caption,
    opacity: 0.85,
  },
  hudButton: {
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  hudButtonText: {
    ...typography.caption,
  },
  deadBanner: {
    backgroundColor: colors.destructive,
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  deadBannerText: {
    ...typography.caption,
  },
  boardContainer: {
    flex: 1,
    borderRadius: radii.glassPanel,
    overflow: 'hidden',
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
  },
  controlsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  secondaryButton: {
    flex: 1,
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  swapButton: {
    flex: 1,
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: colors.objects.splitter,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  disabledButton: {
    opacity: 0.4,
  },
  secondaryButtonText: {
    ...typography.button,
    color: colors.textPrimary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.backgroundTop,
    borderWidth: components.glassPanel.borderWidth,
    borderColor: components.glassPanel.borderColor,
    borderRadius: radii.glassPanel,
    padding: components.glassPanel.padding,
    gap: spacing.md,
    alignItems: 'center',
  },
  modalTitle: {
    ...typography.subheading,
    textAlign: 'center',
  },
  modalAction: {
    width: '100%',
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: components.secondaryButton.paddingVertical,
    paddingHorizontal: components.secondaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  primaryWrapper: {
    width: '100%',
    borderRadius: components.primaryButton.borderRadius,
    overflow: 'hidden',
  },
  primaryButton: {
    paddingVertical: components.primaryButton.paddingVertical,
    paddingHorizontal: components.primaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  primaryButtonText: {
    ...typography.button,
    color: components.primaryButton.textColor,
  },
  destructiveButton: {
    width: '100%',
    borderRadius: components.destructiveButton.borderRadius,
    backgroundColor: components.destructiveButton.backgroundColor,
    paddingVertical: components.destructiveButton.paddingVertical,
    paddingHorizontal: components.destructiveButton.paddingHorizontal,
    alignItems: 'center',
  },
  starRow: {
    flexDirection: 'row',
    gap: components.starRow.gap,
  },
  star: {
    fontSize: components.starRow.starSize,
  },
});
