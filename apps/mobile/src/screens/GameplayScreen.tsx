import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { MoveChar } from '@blockgame/core';
import { SpaceBackground } from '../components/SpaceBackground.js';
import { colors, components, radii, spacing, typography, raisedGold, raised } from '../../theme.js';
import {
  GameController,
  type GameSnapshot,
  type ResumePayload,
} from '../game/gameController.js';
import { getHint, type HintResponse } from '../game/hintService.js';
import { buildDemoTimeline, type DemoTimeline } from '../game/demoTimeline.js';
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
  const [demo, setDemo] = useState<DemoTimeline | null>(null);
  const [demoIdx, setDemoIdx] = useState<number>(0);
  const [demoPlaying, setDemoPlaying] = useState<boolean>(true);
  const [demoSpeed, setDemoSpeed] = useState<number>(1);
  const [snapToken, setSnapToken] = useState<number>(0);
  const demoIdxRef = useRef<number>(0);
  demoIdxRef.current = demoIdx;

  const isHeavy = (cell: number): boolean =>
    (level.switches ?? []).some((sw) => sw.y * level.w + sw.x === cell && sw.type === 'heavy');

  // Hint video: step through the exact solution on the real board at the chosen speed.
  useEffect(() => {
    if (!demo || !demoPlaying) return undefined;
    const delay = 900 / demoSpeed;
    const id = setTimeout(() => {
      const i = demoIdxRef.current;
      if (i >= demo.moves.length) {
        setDemoPlaying(false);
        return;
      }
      feedbackForMove(demo.results[i]!, demo.events[i]!, isHeavy).forEach((k) => playFeedback(k));
      setDemoIdx(i + 1);
    }, delay);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, demoPlaying, demoSpeed, demoIdx]);

  const startDemo = (): void => {
    const t = buildDemoTimeline(controller.compiled, snapshot.state);
    setHintPanelOpen(false);
    if (!t) {
      setActiveHint(getHint(controller.compiled, snapshot.state, 'full_solution'));
      return;
    }
    playFeedback('hint');
    setActiveHint(null);
    setSnapToken((n) => n + 1);
    setDemoIdx(0);
    setDemoSpeed(1);
    setDemoPlaying(true);
    setDemo(t);
  };

  const closeDemo = (): void => {
    setDemo(null);
    setDemoPlaying(false);
    setSnapToken((n) => n + 1);
  };

  const demoSeek = (i: number): void => {
    if (!demo) return;
    setSnapToken((n) => n + 1);
    setDemoIdx(Math.max(0, Math.min(demo.moves.length, i)));
  };

  const SPEEDS = [0.25, 0.5, 1, 2, 4];
  const stepSpeed = (dir: 1 | -1): void => {
    const cur = SPEEDS.indexOf(demoSpeed);
    setDemoSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, cur + dir))]!);
  };

  const handleMove = (move: MoveChar): void => {
    if (paused || demo) return;
    const outcome = controller.move(move);
    setSnapshot(outcome.snapshot);
    setActiveHint(null);
    if (outcome.accepted) {
      feedbackForMove(outcome.resultCode, outcome.events, isHeavy).forEach((k) => playFeedback(k));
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
    if (tier === 'full_solution') {
      startDemo();
      return;
    }
    playFeedback('hint');
    const response = getHint(controller.compiled, snapshot.state, tier);
    setActiveHint(response);
    setHintPanelOpen(false);
  };

  return (
    <SpaceBackground style={styles.root}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.row}>
          {/* 3D isometric board takes the whole left side */}
          <View style={styles.boardContainer}>
            <BoardView
              compiledLevel={controller.compiled}
              state={demo ? demo.states[demoIdx]! : snapshot.state}
              hintOverlay={demo ? null : activeHint}
              onSwipeMove={handleMove}
              snapToken={snapToken}
              swipeEnabled={!demo}
            />
            {activeHint && activeHint.status === 'dead' && !demo ? (
              <View style={styles.deadBanner} testID="dead-end-banner">
                <Text style={styles.deadBannerText}>{activeHint.message}</Text>
              </View>
            ) : null}
          </View>

          {/* Side panel */}
          <View style={styles.sidePanel}>
            <View style={styles.hudCenter}>
              <Text style={styles.levelName}>LEVEL {level.name}</Text>
              <Text style={styles.moveCounter}>
                MOVES {snapshot.moveCount} / PAR {level.par}
              </Text>
            </View>

            {demo ? (
              <View style={styles.panelButtons} testID="hint-player">
                <Text style={styles.moveCounter}>
                  HINT VIDEO {demoIdx}/{demo.moves.length}
                </Text>
                <View style={styles.playerRow}>
                  <Pressable onPress={() => stepSpeed(-1)} style={styles.playerBtn} testID="demo-slower">
                    <Text style={styles.secondaryButtonText}>{'\u25C0\u25C0'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      if (!demoPlaying && demoIdx >= demo.moves.length) demoSeek(0);
                      setDemoPlaying(!demoPlaying);
                    }}
                    style={[styles.playerBtn, styles.playerMain]}
                    testID="demo-play"
                  >
                    <Text style={styles.secondaryButtonText}>
                      {demoPlaying ? '\u275A\u275A' : demoIdx >= demo.moves.length ? '\u21BB' : '\u25B6'}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => stepSpeed(1)} style={styles.playerBtn} testID="demo-faster">
                    <Text style={styles.secondaryButtonText}>{'\u25B6\u25B6'}</Text>
                  </Pressable>
                </View>
                <Text style={styles.moveCounter}>SPEED {demoSpeed}x</Text>
                <View style={styles.playerRow}>
                  <Pressable
                    onPress={() => {
                      setDemoPlaying(false);
                      demoSeek(demoIdx - 1);
                    }}
                    style={styles.playerBtn}
                    testID="demo-back"
                  >
                    <Text style={styles.secondaryButtonText}>{'\u23EE'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setDemoPlaying(false);
                      demoSeek(demoIdx + 1);
                    }}
                    style={styles.playerBtn}
                    testID="demo-forward"
                  >
                    <Text style={styles.secondaryButtonText}>{'\u23ED'}</Text>
                  </Pressable>
                </View>
                <Pressable onPress={closeDemo} style={styles.destructiveButton} testID="demo-close">
                  <Text style={styles.secondaryButtonText}>CLOSE</Text>
                </Pressable>
              </View>
            ) : (
              <View style={styles.panelButtons}>
                <Pressable onPress={() => setHintPanelOpen(true)} style={styles.hudButton} testID="hud-hint">
                  <Text style={styles.hudButtonText}>HINT</Text>
                </Pressable>
                <Pressable
                  onPress={handleUndo}
                  disabled={!snapshot.canUndo}
                  style={[styles.hudButton, !snapshot.canUndo && styles.disabledButton]}
                  testID="control-undo"
                >
                  <Text style={styles.hudButtonText}>UNDO</Text>
                </Pressable>
                {snapshot.canSwap ? (
                  <Pressable onPress={() => handleMove('S')} style={styles.swapButton} testID="control-swap">
                    <Text style={styles.hudButtonText}>SWAP</Text>
                  </Pressable>
                ) : null}
                <Pressable onPress={handleRestart} style={styles.hudButton} testID="control-restart">
                  <Text style={styles.hudButtonText}>RESTART</Text>
                </Pressable>
                <Pressable onPress={() => setPaused(true)} style={styles.hudButton} testID="hud-pause">
                  <Text style={styles.hudButtonText}>PAUSE</Text>
                </Pressable>
              </View>
            )}
          </View>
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
                <Text style={styles.secondaryButtonText}>TIER 3 • WATCH SOLUTION VIDEO</Text>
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
    </SpaceBackground>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    padding: spacing.sm,
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
  },
  sidePanel: {
    width: 150,
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  panelButtons: {
    gap: spacing.sm,
  },
  playerRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    justifyContent: 'center',
  },
  playerBtn: {
    ...raised,
    flex: 1,
    borderRadius: components.secondaryButton.borderRadius,
    backgroundColor: components.secondaryButton.backgroundColor,
    borderWidth: components.secondaryButton.borderWidth,
    borderColor: components.secondaryButton.borderColor,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  playerMain: {
    flex: 1.4,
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
    ...raised,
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
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    right: spacing.sm,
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
  },
  controlsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  secondaryButton: {
    ...raised,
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
    ...raised,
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
    ...raisedGold,
    paddingVertical: components.primaryButton.paddingVertical,
    paddingHorizontal: components.primaryButton.paddingHorizontal,
    alignItems: 'center',
  },
  primaryButtonText: {
    ...typography.button,
    color: components.primaryButton.textColor,
  },
  destructiveButton: {
    ...raised,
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
