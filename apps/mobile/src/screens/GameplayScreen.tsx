import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import type { MoveChar } from '@blockgame/core';
import { GlassButton, GoldButton, Screen, Stars, ui } from '../ui/kit.js';
import { playUi } from '../platform/uiSound.js';
import {
  GameController,
  type GameSnapshot,
  type ResumePayload,
} from '../game/gameController.js';
import { getHint, type HintResponse } from '../game/hintService.js';
import { buildDemoTimeline, type DemoTimeline } from '../game/demoTimeline.js';
import { MotionSequenceController, type MotionDoneMessage, type MotionSequenceState } from '../game/motionSequence.js';
import { BoardView } from '../renderer/BoardView.js';
import type { MoveEventPayload } from '../renderer/boardPayload.js';
import type { FinishId } from '../storage/shopStore.js';
import { crumb } from '../diagnostics.js';
import { playFeedback } from '../platform/feedback.js';
import { feedbackForMove } from '../platform/feedbackMap.js';
import type { HintTier, LevelData } from '../types/level.js';

export interface GameplayScreenProps {
  readonly level: LevelData;
  readonly initialResume?: ResumePayload | null;
  readonly finishId?: FinishId;
  readonly coins?: number;
  readonly previousBestMoves?: number | null;
  readonly onLevelComplete: (levelId: number, moves: number, stars: 0 | 1 | 2 | 3) => void;
  readonly onSaveResume: (payload: ResumePayload | null) => void;
  readonly onNextLevel?: () => void;
  readonly onExit: () => void;
}

export const GameplayScreen: React.FC<GameplayScreenProps> = ({
  level,
  initialResume,
  finishId = 'rose',
  coins = 0,
  previousBestMoves = null,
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
  const [fellReason, setFellReason] = useState<'edge' | 'glass'>('edge');
  const [lastMoveEvent, setLastMoveEvent] = useState<MoveEventPayload | null>(null);
  const moveSeqRef = useRef<number>(0);
  const demoIdxRef = useRef<number>(0);
  demoIdxRef.current = demoIdx;
  const winStarsRef = useRef<number>(0);
  const [motionState, setMotionState] = useState<MotionSequenceState>({
    pendingSeq: null,
    pendingDialog: null,
    visibleDialog: null,
    motionLocked: false,
  });
  const motionSeq = useMemo(
    () =>
      new MotionSequenceController({
        onChange: (next) => setMotionState(next),
        onDialogOpen: (kind) => {
          if (kind === 'won' && winStarsRef.current > 0) {
            const st = winStarsRef.current;
            const isWorldClear = level.id % 10 === 0 && st === 3;
            const chime = isWorldClear ? 'stars_world' : st === 3 ? 'stars_3' : st === 2 ? 'stars_2' : 'stars_1';
            playUi(chime);
          }
        },
        onTimeout: (timedOutSeq, kind) => {
          crumb(`play: motionDone timeout seq=${timedOutSeq} kind=${kind}`);
          if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.warn(`[GameplayScreen] motionDone timed out for seq=${timedOutSeq} (${kind}); opening dialog`);
          }
        },
      }),
    [level.id],
  );
  useEffect(() => () => motionSeq.cancel(), [motionSeq]);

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
    motionSeq.cancel();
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
    motionSeq.cancel();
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
    if (paused || demo || motionSeq.getState().motionLocked) return;
    const outcome = controller.move(move);
    let seq = moveSeqRef.current;
    if (outcome.accepted) {
      seq = moveSeqRef.current + 1;
      moveSeqRef.current = seq;
      setLastMoveEvent({ seq, move, resultCode: outcome.resultCode, events: outcome.events });
    }
    setSnapshot(outcome.snapshot);
    setActiveHint(null);
    if (outcome.snapshot.status === 'fallen') {
      const glass = outcome.events.some((e) => e.startsWith('crack:'));
      setFellReason(glass ? 'glass' : 'edge');
      playUi(glass ? 'fell_glass' : 'fell_edge');
      motionSeq.beginMove(seq, 'fallen');
    }
    if (outcome.accepted) {
      feedbackForMove(outcome.resultCode, outcome.events, isHeavy).forEach((k) => playFeedback(k));
    }
    if (outcome.snapshot.status === 'won') {
      winStarsRef.current = outcome.snapshot.stars;
      motionSeq.beginMove(seq, 'won');
      onSaveResume(null);
      onLevelComplete(level.id, outcome.snapshot.moveCount, outcome.snapshot.stars);
    } else if (outcome.snapshot.status === 'playing') {
      onSaveResume(controller.exportResumePayload());
    }
  };

  const handleMotionDone = (msg: MotionDoneMessage): void => {
    if (demo) return;
    motionSeq.handleMotionDone(msg);
  };

  const handleUndo = (): void => {
    motionSeq.cancel();
    playFeedback('tap');
    const next = controller.undo();
    setLastMoveEvent(null);
    setSnapToken((n) => n + 1);
    setSnapshot(next);
    setActiveHint(null);
    onSaveResume(controller.exportResumePayload());
  };

  const handleRestart = (): void => {
    motionSeq.cancel();
    playFeedback('tap');
    const next = controller.restart();
    setLastMoveEvent(null);
    setSnapToken((n) => n + 1);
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
    const response = getHint(controller.compiled, snapshot.state, tier);
    if (response.status === 'dead') {
      playUi('warn');
    } else {
      playFeedback('hint');
    }
    setActiveHint(response);
    setHintPanelOpen(false);
  };

  const over = snapshot.moveCount > level.par;
  const parState = snapshot.moveCount < level.par ? 'UNDER' : snapshot.moveCount === level.par ? 'AT PAR' : 'OVER';
  const parColor = parState === 'UNDER' ? ui.ok : parState === 'AT PAR' ? ui.gold : ui.warn;
  const deadEnd = activeHint && activeHint.status === 'dead' && !demo;
  const WORD: Record<string, string> = { L: 'left', R: 'right', U: 'up', D: 'down', S: 'swap' };
  const ARROW: Record<string, string> = { L: '\u2190', R: '\u2192', U: '\u2191', D: '\u2193', S: '\u21C4' };
  const hintBanner =
    activeHint && activeHint.status === 'solvable' && !demo
      ? activeHint.tier === 'next_move'
        ? `Roll ${WORD[activeHint.nextMove] ?? activeHint.nextMove}`
        : `Next moves ${activeHint.moves.map((m) => ARROW[m] ?? m).join(' ')}`
      : null;

  const isNewBest = previousBestMoves === null || snapshot.moveCount < previousBestMoves;
  const coinReward = snapshot.stars === 3 ? 25 : snapshot.stars === 2 ? 15 : 10;

  const HudPill: React.FC<{ id: string; label: string; glyph: string; onPress: () => void; disabled?: boolean; accent?: boolean }> = ({
    id,
    label,
    glyph,
    onPress,
    disabled,
    accent,
  }) => (
    <Pressable
      testID={id}
      disabled={disabled}
      onPress={() => {
        playUi('ui_tap_soft');
        onPress();
      }}
      style={({ pressed }) => [s.action, accent && s.actionAccent, disabled && { opacity: 0.4 }, pressed && { opacity: 0.85 }]}
    >
      <Text style={[s.actionGlyph, accent && { color: ui.pink }]}>{glyph}</Text>
      <Text style={s.actionLabel}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen variant="play">
      {/* Full-bleed 2D Canvas Isometric Board */}
      <View style={StyleSheet.absoluteFill}>
        <BoardView
          compiledLevel={controller.compiled}
          state={demo ? demo.states[demoIdx]! : snapshot.state}
          hintOverlay={demo ? null : activeHint}
          onSwipeMove={handleMove}
          snapToken={snapToken}
          swipeEnabled={!demo}
          finishId={finishId}
          lastMove={
            demo && demoIdx > 0
              ? {
                  seq: 100000 + demoIdx,
                  move: demo.moves[demoIdx - 1]!,
                  resultCode: demo.results[demoIdx - 1]!,
                  events: demo.events[demoIdx - 1]!,
                }
              : lastMoveEvent
          }
        />
      </View>

      {/* Floating Status Banners (Dead-End / Hint / Solution Watching) */}
      {!motionState.motionLocked && deadEnd ? (
        <View style={[s.banner, s.bannerDead]} testID="dead-end-banner">
          <Text style={s.bannerText}>{'\u26A0'} Dead end. Undo or restart.</Text>
        </View>
      ) : !motionState.motionLocked && hintBanner ? (
        <Pressable style={s.banner} onPress={() => setActiveHint(null)} testID="hint-banner">
          <Text style={s.bannerText}>
            {'\u2726'} Hint {'\u00b7'} {hintBanner}  {'\u2715'}
          </Text>
        </Pressable>
      ) : null}
      {demo ? (
        <View style={[s.banner, s.bannerWatch]} testID="hint-player">
          <Text style={s.bannerText}>
            {'\u25B6'} Watching solution {'\u00b7'} step {demoIdx} of {demo.moves.length}
          </Text>
        </View>
      ) : null}

      {/* Top Row: Pause + Level Meta (Left) | Sleek Single-Row Moves & Par Pill (Right) */}
      <View style={s.topRow} pointerEvents="box-none">
        <View style={s.topLeft}>
          <Pressable
            onPress={() => {
              playUi('ui_tap');
              setPaused(true);
            }}
            style={s.round}
            testID="hud-pause"
            accessibilityLabel="Pause"
          >
            <Text style={s.roundGlyph}>{'\u275A\u275A'}</Text>
          </Pressable>
          <View>
            <Text style={s.lvl}>Level {level.id}</Text>
            <Text style={s.world}>
              World {level.chapter} {'\u00b7'} {level.chapterName}
            </Text>
          </View>
        </View>

        <View style={s.movesPill} testID="moves-pill">
          <Text style={[s.movesNum, over && { color: ui.warn }]}>{snapshot.moveCount}</Text>
          <Text style={s.movesLabel}>{snapshot.moveCount === 1 ? 'move' : 'moves'}</Text>
          <View style={s.divider} />
          <Text style={s.parText}>Par {level.par}</Text>
          <View style={[s.parBadge, { borderColor: parColor }]}>
            <View style={[s.parDot, { backgroundColor: parColor }]} />
            <Text style={[s.parBadgeText, { color: parColor }]}>{parState}</Text>
          </View>
        </View>
      </View>

      {/* Bottom Row: Undo + Restart (Left) | Swap + Hint (Right) OR Solution Transport */}
      <View style={s.bottomRow} pointerEvents="box-none">
        {demo ? (
          <View style={s.transport} testID="hint-transport">
            <Pressable
              onPress={() => {
                playUi('ui_tap_soft');
                stepSpeed(-1);
              }}
              style={s.tBtn}
              testID="demo-slower"
            >
              <Text style={s.tGlyph}>{'\u25C0\u25C0'}</Text>
            </Pressable>
            <Text style={s.speed}>{demoSpeed}x</Text>
            <Pressable
              onPress={() => {
                playUi('ui_tap_soft');
                stepSpeed(1);
              }}
              style={s.tBtn}
              testID="demo-faster"
            >
              <Text style={s.tGlyph}>{'\u25B6\u25B6'}</Text>
            </Pressable>
            <View style={s.tDivider} />
            <Pressable
              onPress={() => {
                setDemoPlaying(false);
                demoSeek(demoIdx - 1);
              }}
              style={s.tBtn}
              testID="demo-back"
            >
              <Text style={s.tGlyph}>{'\u2039'}</Text>
            </Pressable>
            <Pressable
              testID="demo-play"
              onPress={() => {
                playUi('ui_tap_soft');
                if (!demoPlaying && demoIdx >= demo.moves.length) demoSeek(0);
                setDemoPlaying(!demoPlaying);
              }}
              style={[s.tBtn, s.tPlay]}
            >
              <Text style={[s.tGlyph, { color: '#fff' }]}>
                {demoPlaying ? '\u275A\u275A' : demoIdx >= demo.moves.length ? '\u21BB' : '\u25B6'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setDemoPlaying(false);
                demoSeek(demoIdx + 1);
              }}
              style={s.tBtn}
              testID="demo-forward"
            >
              <Text style={s.tGlyph}>{'\u203a'}</Text>
            </Pressable>
            <View style={s.tDivider} />
            <Text style={s.progressText}>
              {demoIdx}/{demo.moves.length}
            </Text>
            <Pressable onPress={closeDemo} style={s.tClose} testID="demo-close">
              <Text style={s.tCloseText}>Close</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={s.group}>
              <HudPill id="control-undo" label="Undo" glyph={'\u21B6'} onPress={handleUndo} disabled={!snapshot.canUndo} />
              <HudPill id="control-restart" label="Restart" glyph={'\u27F3'} onPress={handleRestart} />
            </View>
            <View style={s.group}>
              {snapshot.canSwap ? <HudPill id="control-swap" label="Swap" glyph={'\u21C4'} onPress={() => handleMove('S')} /> : null}
              <HudPill id="hud-hint" label="Hint" glyph={'\u2726'} onPress={() => setHintPanelOpen(true)} accent />
            </View>
          </>
        )}
      </View>

      {/* HINT PANEL MODAL (ditto hint_system.html — 3 side-by-side tier cards) */}
      <Modal
        visible={hintPanelOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setHintPanelOpen(false)}
        supportedOrientations={['landscape']}
      >
        <View style={s.scrim}>
          <View style={s.hintCard} testID="hint-panel-modal">
            <View style={s.modalHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={s.kickerRow}>
                  <View style={[s.kickerDot, { backgroundColor: ui.cyan }]} />
                  <Text style={[s.kickerText, { color: ui.cyan }]}>HINT {'\u00b7'} LEVEL {level.id}</Text>
                </View>
                <View style={s.titleInline}>
                  <Text style={s.modalTitle}>How much help would you like?</Text>
                  <Text style={s.modalSub}>
                    World {level.chapter} {'\u00b7'} {level.chapterName}
                  </Text>
                </View>
              </View>
              <Pressable onPress={() => setHintPanelOpen(false)} style={s.closeCircle} accessibilityLabel="Close hints">
                <Text style={s.closeGlyph}>{'\u2715'}</Text>
              </Pressable>
            </View>

            <View style={s.tierRow}>
              <Pressable
                onPress={() => handleRequestHint('next_move')}
                testID="hint-next-move"
                style={({ pressed }) => [s.tierCard, pressed && { opacity: 0.88 }]}
              >
                <View style={s.tierTop}>
                  <View style={s.tierIcon}><Text style={s.tierIconText}>{'\u2192'}</Text></View>
                  <View style={s.tierTag}><Text style={s.tierTagText}>1 STEP</Text></View>
                </View>
                <Text style={s.tierTitle}>Next move</Text>
                <Text style={s.tierDesc}>Shows just the next right move on the board.</Text>
              </Pressable>

              <Pressable
                onPress={() => handleRequestHint('next_3_moves')}
                testID="hint-next-3"
                style={({ pressed }) => [s.tierCard, pressed && { opacity: 0.88 }]}
              >
                <View style={s.tierTop}>
                  <View style={s.tierIcon}><Text style={s.tierIconText}>{'\u2197'}</Text></View>
                  <View style={s.tierTag}><Text style={s.tierTagText}>3 STEPS</Text></View>
                </View>
                <Text style={s.tierTitle}>Next 3 moves</Text>
                <Text style={s.tierDesc}>Highlights the next three moves in sequence.</Text>
              </Pressable>

              <Pressable
                onPress={() => handleRequestHint('full_solution')}
                testID="hint-watch"
                style={({ pressed }) => [s.tierCard, s.tierCardVideo, pressed && { opacity: 0.88 }]}
              >
                <View style={s.tierTop}>
                  <View style={[s.tierIcon, s.tierIconRose]}><Text style={[s.tierIconText, { color: '#fff' }]}>{'\u25B6'}</Text></View>
                  <View style={[s.tierTag, s.tierTagCyan]}><Text style={[s.tierTagText, { color: ui.cyan }]}>FULL VIDEO</Text></View>
                </View>
                <Text style={s.tierTitle}>Watch solution</Text>
                <Text style={s.tierDesc}>Plays the full solution on the board, move by move.</Text>
              </Pressable>
            </View>

            <View style={s.reassureBar}>
              <Text style={s.reassureText}>
                <Text style={{ color: ui.ok }}>{'\u2713'} Always exact</Text> {'\u00b7'} Starts from where you are now {'\u00b7'}{' '}
                <Text style={{ color: ui.cream, fontWeight: '700' }}>Free</Text> (0 coins)
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* PAUSE MODAL */}
      <Modal
        visible={paused}
        transparent
        animationType="fade"
        onRequestClose={() => setPaused(false)}
        supportedOrientations={['landscape']}
      >
        <View style={s.scrim}>
          <View style={s.pauseCard} testID="pause-modal">
            <View style={s.kickerRow}>
              <View style={[s.kickerDot, { backgroundColor: ui.pink }]} />
              <Text style={s.kickerText}>
                LEVEL {level.id} {'\u00b7'} WORLD {level.chapter}
              </Text>
            </View>
            <Text style={s.modalTitle}>Paused</Text>
            <GoldButton label="Resume" glyph={'\u25B6'} onPress={() => setPaused(false)} testID="pause-resume" />
            <View style={s.pair}>
              <GlassButton label="Restart" onPress={handleRestart} style={s.half} testID="pause-restart" />
              <GlassButton label="Levels" onPress={onExit} style={s.half} testID="pause-levels" />
            </View>
          </View>
        </View>
      </Modal>

      {/* FELL OFF MODAL (ditto fell_off.html) */}
      <Modal visible={!demo && motionState.visibleDialog === 'fallen'} transparent animationType="fade" supportedOrientations={['landscape']}>
        <View style={s.scrim}>
          <View style={s.fellCard} testID="failed-modal">
            <View style={s.modalHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={s.kickerRow}>
                  <View style={[s.kickerDot, { backgroundColor: ui.warn }]} />
                  <Text style={[s.kickerText, { color: ui.warn }]}>
                    {fellReason === 'glass' ? 'GLASS SHATTERED' : 'OFF THE EDGE'}
                  </Text>
                </View>
                <View style={s.titleInline}>
                  <Text style={s.modalTitle}>Fell off</Text>
                  <Text style={s.modalSub}>
                    Level {level.id} {'\u00b7'} World {level.chapter} {'\u00b7'} {level.chapterName}
                  </Text>
                </View>
              </View>
              <View style={s.compactPill}>
                <Text style={s.compactPillStrong}>{snapshot.moveCount} moves</Text>
                <Text style={s.compactPillMuted}>{'\u00b7'} Par {level.par}</Text>
              </View>
            </View>

            <View style={s.reasonStrip}>
              <View style={s.reasonBadge}>
                <Text style={{ color: ui.warn, fontSize: 15, fontWeight: '800' }}>{fellReason === 'glass' ? '\u25C7' : '\u21B4'}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={s.reasonHead}>
                  {fellReason === 'glass' ? 'Glass breaks under a standing block.' : 'The block rolled over the edge.'}
                </Text>
                <Text style={s.reasonSub}>
                  {fellReason === 'glass'
                    ? 'Lay the block flat to cross glass tiles safely.'
                    : 'Step back one move to try a different path.'}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  handleUndo();
                  setHintPanelOpen(true);
                }}
                style={s.quickHintBtn}
              >
                <Text style={s.quickHintText}>{'\u2726'} Hint</Text>
              </Pressable>
            </View>

            <View style={s.modalFooter}>
              <View style={s.footerLeft}>
                <GlassButton label="Levels" onPress={onExit} testID="fell-levels" />
                <GlassButton label="Restart" onPress={handleRestart} testID="fell-restart" />
              </View>
              <Pressable
                onPress={handleUndo}
                testID="fell-undo"
                style={({ pressed }) => [s.ctaWrap, pressed && { opacity: 0.9 }]}
              >
                <LinearGradient
                  colors={['#ff4f87', '#ec2f6b', '#b3194c']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={s.ctaBtn}
                >
                  <Text style={s.ctaText}>{'\u21B6'} Undo Last Move</Text>
                </LinearGradient>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* LEVEL COMPLETE MODAL (ditto level_complete.html) */}
      <Modal visible={!demo && motionState.visibleDialog === 'won'} transparent animationType="fade" supportedOrientations={['landscape']}>
        <View style={s.scrim}>
          <View style={s.completeCard} testID="complete-modal">
            <View style={s.modalHeader}>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={s.kickerRow}>
                  <View style={[s.kickerDot, { backgroundColor: ui.ok }]} />
                  <Text style={[s.kickerText, { color: ui.ok }]}>LEVEL COMPLETE</Text>
                </View>
                <View style={s.titleInline}>
                  <Text style={s.modalTitle}>Level {level.id}</Text>
                  <Text style={s.modalSub}>
                    World {level.chapter} {'\u00b7'} {level.chapterName}
                  </Text>
                </View>
              </View>
              <View style={s.coinBalancePill}>
                <Text style={{ color: ui.gold, fontSize: 13 }}>{'\u25CF'}</Text>
                <Text style={s.compactPillStrong}>{coins}</Text>
                <Text style={s.compactPillMuted}>coins</Text>
              </View>
            </View>

            <View style={s.completeBody}>
              <View style={s.starsCard}>
                <Stars count={snapshot.stars} size={34} elevatedCenter />
                <Text style={s.starsCaption}>{snapshot.stars} of 3 stars</Text>
              </View>

              <View style={s.statsCol}>
                <View style={s.metricCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.metricKicker}>MOVES</Text>
                    <View style={s.metricValRow}>
                      <Text style={s.metricVal}>{snapshot.moveCount} moves</Text>
                      <Text style={s.metricPar}>Par {level.par}</Text>
                    </View>
                  </View>
                  {isNewBest ? (
                    <View style={s.bestBadge}>
                      <Text style={s.bestBadgeText}>{'\u2605'} NEW BEST</Text>
                    </View>
                  ) : null}
                </View>

                <View style={s.metricCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.metricKicker}>REWARD</Text>
                    <Text style={s.metricVal}>
                      {snapshot.stars === 3 ? 'Par mastery' : 'Level cleared'}
                    </Text>
                  </View>
                  <View style={s.rewardPill}>
                    <Text style={{ color: ui.gold, fontSize: 11 }}>{'\u25CF'}</Text>
                    <Text style={s.rewardText}>+{coinReward}</Text>
                  </View>
                </View>
              </View>
            </View>

            <View style={s.modalFooter}>
              <View style={s.footerLeft}>
                <GlassButton label="Levels" onPress={onExit} testID="complete-levels" />
                <GlassButton label="Replay" onPress={handleRestart} testID="complete-replay" />
              </View>
              {onNextLevel ? (
                <Pressable
                  onPress={() => {
                    playUi('ui_tap');
                    onNextLevel();
                  }}
                  testID="complete-next"
                  style={({ pressed }) => [s.ctaWrap, pressed && { opacity: 0.9 }]}
                >
                  <LinearGradient
                    colors={['#ff4f87', '#ec2f6b', '#b3194c']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={s.ctaBtn}
                  >
                    <Text style={s.ctaText}>Next Level</Text>
                    <View style={s.nextBadge}>
                      <Text style={s.nextBadgeText}>{level.id + 1}</Text>
                    </View>
                    <Text style={s.ctaText}>{'\u2192'}</Text>
                  </LinearGradient>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </Screen>
  );
};

const glass = { backgroundColor: 'rgba(16, 21, 35, 0.66)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.11)' } as const;

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', ...glass },
  roundGlyph: { color: ui.cream, fontSize: 12, fontWeight: '900' },
  lvl: { color: ui.cream, fontSize: 15, fontWeight: '700' },
  world: { color: ui.dim, fontSize: 11, fontWeight: '500' },
  movesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    ...glass,
  },
  movesNum: { color: ui.cream, fontSize: 17, fontWeight: '800' },
  movesLabel: { color: ui.muted, fontSize: 11.5, fontWeight: '600' },
  divider: { width: 1, height: 16, backgroundColor: 'rgba(255, 255, 255, 0.14)' },
  parText: { color: ui.dim, fontSize: 11.5, fontWeight: '700' },
  parBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: 999,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  parDot: { width: 5, height: 5, borderRadius: 2.5 },
  parBadgeText: { fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  bottomRow: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  group: { flexDirection: 'row', gap: 9 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 16, borderRadius: 999, ...glass },
  actionAccent: { borderColor: 'rgba(236, 47, 107, 0.48)', backgroundColor: 'rgba(236, 47, 107, 0.16)' },
  actionGlyph: { color: ui.dim, fontSize: 14, fontWeight: '700' },
  actionLabel: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  banner: { position: 'absolute', top: 10, alignSelf: 'center', minHeight: 34, paddingHorizontal: 15, paddingVertical: 7, borderRadius: 999, ...glass },
  bannerDead: { borderColor: 'rgba(255, 140, 107, 0.46)', backgroundColor: 'rgba(46, 20, 24, 0.90)' },
  bannerWatch: { borderColor: 'rgba(94, 230, 184, 0.48)' },
  bannerText: { color: ui.cream, fontSize: 12, fontWeight: '600' },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 7, alignSelf: 'center', marginHorizontal: 'auto', paddingVertical: 5, paddingHorizontal: 11, borderRadius: 999, ...glass },
  tBtn: { minWidth: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  tPlay: { backgroundColor: '#ec2f6b' },
  tGlyph: { color: ui.cream, fontSize: 12, fontWeight: '800' },
  tDivider: { width: 1, height: 22, backgroundColor: ui.lineSoft },
  speed: { color: ui.cream, fontSize: 12, fontWeight: '700', minWidth: 32, textAlign: 'center' },
  progressText: { color: ui.dim, fontSize: 12, fontWeight: '700', minWidth: 36, textAlign: 'center' },
  tClose: { minHeight: 38, paddingHorizontal: 13, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,92,114,0.48)' },
  tCloseText: { color: '#ff99a8', fontSize: 12.5, fontWeight: '700' },

  // Shared Modal Chrome
  scrim: { flex: 1, backgroundColor: 'rgba(6, 9, 16, 0.72)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kickerDot: { width: 6, height: 6, borderRadius: 3 },
  kickerText: { color: ui.pink, fontSize: 10, fontWeight: '800', letterSpacing: 1.1 },
  titleInline: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  modalTitle: { color: ui.cream, fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  modalSub: { color: ui.dim, fontSize: 12, fontWeight: '500' },
  modalFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 2 },
  footerLeft: { flexDirection: 'row', gap: 8 },
  compactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
  },
  coinBalancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    minHeight: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(244, 196, 98, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(244, 196, 98, 0.28)',
  },
  compactPillStrong: { color: ui.cream, fontSize: 12.5, fontWeight: '700' },
  compactPillMuted: { color: ui.dim, fontSize: 11.5, fontWeight: '500' },
  ctaWrap: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255, 178, 204, 0.5)',
    shadowColor: '#ec2f6b',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  ctaBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 42, paddingHorizontal: 18, borderRadius: 999 },
  ctaText: { color: '#ffffff', fontSize: 13.5, fontWeight: '800' },
  nextBadge: { paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.22)' },
  nextBadgeText: { color: '#ffffff', fontSize: 11, fontWeight: '800' },

  // Level Complete Card
  completeCard: {
    width: '100%',
    maxWidth: 520,
    borderRadius: 22,
    backgroundColor: 'rgba(14, 18, 31, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 18,
    gap: 13,
  },
  completeBody: { flexDirection: 'row', gap: 11 },
  starsCard: {
    flex: 0.92,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  starsCaption: { color: ui.dim, fontSize: 12, fontWeight: '600' },
  statsCol: { flex: 1.15, gap: 9 },
  metricCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 13,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  metricKicker: { color: ui.muted, fontSize: 9.5, fontWeight: '700', letterSpacing: 1 },
  metricValRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 2 },
  metricVal: { color: ui.cream, fontSize: 14.5, fontWeight: '700' },
  metricPar: { color: ui.dim, fontSize: 11.5, fontWeight: '500' },
  bestBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 999,
    backgroundColor: 'rgba(94, 230, 184, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(94, 230, 184, 0.36)',
  },
  bestBadgeText: { color: ui.ok, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  rewardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(244, 196, 98, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(244, 196, 98, 0.36)',
  },
  rewardText: { color: '#ffe299', fontSize: 12, fontWeight: '800' },

  // Fell Off Card
  fellCard: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 22,
    backgroundColor: 'rgba(14, 18, 31, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 140, 107, 0.34)',
    padding: 18,
    gap: 13,
  },
  reasonStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 12,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
  },
  reasonBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 140, 107, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 140, 107, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reasonHead: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  reasonSub: { color: ui.dim, fontSize: 11.5 },
  quickHintBtn: {
    paddingHorizontal: 12,
    minHeight: 34,
    borderRadius: 999,
    backgroundColor: 'rgba(111, 227, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(111, 227, 255, 0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickHintText: { color: ui.cyan, fontSize: 12, fontWeight: '700' },

  // Hint Panel Card
  hintCard: {
    width: '100%',
    maxWidth: 560,
    borderRadius: 22,
    backgroundColor: 'rgba(14, 18, 31, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 18,
    gap: 13,
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeGlyph: { color: ui.dim, fontSize: 13, fontWeight: '700' },
  tierRow: { flexDirection: 'row', gap: 10 },
  tierCard: {
    flex: 1,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    padding: 12,
    gap: 6,
  },
  tierCardVideo: {
    backgroundColor: 'rgba(24, 34, 58, 0.72)',
    borderColor: 'rgba(111, 227, 255, 0.34)',
  },
  tierTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  tierIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierIconRose: { backgroundColor: '#ec2f6b' },
  tierIconText: { color: ui.cream, fontSize: 13, fontWeight: '800' },
  tierTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
  },
  tierTagCyan: { backgroundColor: 'rgba(111, 227, 255, 0.14)' },
  tierTagText: { color: ui.dim, fontSize: 9, fontWeight: '800', letterSpacing: 0.6 },
  tierTitle: { color: ui.cream, fontSize: 14, fontWeight: '700' },
  tierDesc: { color: ui.dim, fontSize: 11, lineHeight: 15 },
  reassureBar: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.035)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    alignItems: 'center',
  },
  reassureText: { color: ui.dim, fontSize: 11.5, fontWeight: '500' },

  // Pause Card
  pauseCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    backgroundColor: 'rgba(14, 18, 31, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    padding: 20,
    gap: 12,
  },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
});
