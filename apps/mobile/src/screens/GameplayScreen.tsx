import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { MoveChar } from '@blockgame/core';
import { Dialog, GlassButton, GoldButton, IconBtn, ProgressBar, Screen, Stars, ui } from '../ui/kit.js';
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

  const over = snapshot.moveCount > level.par;

  return (
    <Screen variant="play">
      <View style={s.row}>
        {/* 3D board: untouched, fills the left side */}
        <View style={s.boardContainer}>
          <BoardView
            compiledLevel={controller.compiled}
            state={demo ? demo.states[demoIdx]! : snapshot.state}
            hintOverlay={demo ? null : activeHint}
            onSwipeMove={handleMove}
            snapToken={snapToken}
            swipeEnabled={!demo}
          />
          {activeHint && activeHint.status === 'dead' && !demo ? (
            <View style={s.deadBanner} testID="dead-end-banner">
              <Text style={s.deadBannerText}>{activeHint.message}</Text>
            </View>
          ) : null}
        </View>

        {/* Control rail */}
        <View style={s.rail}>
          <View style={s.info}>
            <Text style={s.lvl}>LEVEL {level.name}</Text>
            <View style={s.movesRow}>
              <Text style={[s.moves, over && { color: ui.danger }]}>{snapshot.moveCount}</Text>
              <Text style={s.par}> / PAR {level.par}</Text>
            </View>
            <ProgressBar ratio={snapshot.moveCount / Math.max(1, level.par)} color={over ? ui.danger : ui.gold} />
          </View>

          {demo ? (
            <View style={s.group} testID="hint-player">
              <Text style={s.demoTitle}>
                HINT VIDEO {demoIdx}/{demo.moves.length}
              </Text>
              <ProgressBar ratio={demoIdx / Math.max(1, demo.moves.length)} color={ui.ok} />
              <View style={s.pair}>
                <IconBtn glyph={'\u23EA'} label="SLOWER" onPress={() => stepSpeed(-1)} testID="demo-slower" size={54} />
                <IconBtn
                  glyph={demoPlaying ? '\u275A\u275A' : demoIdx >= demo.moves.length ? '\u21BB' : '\u25B6'}
                  label={demoPlaying ? 'PAUSE' : 'PLAY'}
                  accent
                  size={54}
                  testID="demo-play"
                  onPress={() => {
                    if (!demoPlaying && demoIdx >= demo.moves.length) demoSeek(0);
                    setDemoPlaying(!demoPlaying);
                  }}
                />
                <IconBtn glyph={'\u23E9'} label="FASTER" onPress={() => stepSpeed(1)} testID="demo-faster" size={54} />
              </View>
              <Text style={s.speed}>SPEED {demoSpeed}x</Text>
              <View style={s.pair}>
                <GlassButton
                  label="BACK"
                  onPress={() => {
                    setDemoPlaying(false);
                    demoSeek(demoIdx - 1);
                  }}
                  testID="demo-back"
                  style={s.half}
                />
                <GlassButton
                  label="STEP"
                  onPress={() => {
                    setDemoPlaying(false);
                    demoSeek(demoIdx + 1);
                  }}
                  testID="demo-forward"
                  style={s.half}
                />
              </View>
              <GlassButton label="CLOSE VIDEO" tone="danger" onPress={closeDemo} testID="demo-close" />
            </View>
          ) : (
            <View style={s.group}>
              <View style={s.pair}>
                <IconBtn glyph={'\u{1F4A1}'} label="HINT" onPress={() => setHintPanelOpen(true)} testID="hud-hint" accent size={72} />
                <IconBtn glyph={'\u21B6'} label="UNDO" onPress={handleUndo} disabled={!snapshot.canUndo} testID="control-undo" size={72} />
              </View>
              <View style={s.pair}>
                <IconBtn glyph={'\u27F3'} label="RESTART" onPress={handleRestart} testID="control-restart" size={72} />
                <IconBtn glyph={'\u275A\u275A'} label="PAUSE" onPress={() => setPaused(true)} testID="hud-pause" size={72} />
              </View>
              {snapshot.canSwap ? (
                <GlassButton label="SWAP BLOCK" glyph={'\u21C4'} onPress={() => handleMove('S')} testID="control-swap" />
              ) : null}
            </View>
          )}
        </View>
      </View>

      {/* Hints */}
      <Dialog visible={hintPanelOpen} title="NEED A HINT?" testID="hint-panel-modal" onRequestClose={() => setHintPanelOpen(false)}>
        <GlassButton label="NEXT MOVE" glyph={'\u2460'} onPress={() => handleRequestHint('next_move')} />
        <GlassButton label="NEXT 3 MOVES" glyph={'\u2462'} onPress={() => handleRequestHint('next_3_moves')} />
        <GoldButton label="WATCH SOLUTION" sub="VIDEO FROM HERE" glyph={'\u25B6'} onPress={() => handleRequestHint('full_solution')} />
        <GlassButton label="CLOSE" onPress={() => setHintPanelOpen(false)} />
      </Dialog>

      {/* Pause */}
      <Dialog visible={paused} title="PAUSED" testID="pause-modal" onRequestClose={() => setPaused(false)}>
        <GoldButton label="RESUME" glyph={'\u25B6'} onPress={() => setPaused(false)} />
        <GlassButton label="RESTART" glyph={'\u27F3'} onPress={handleRestart} />
        <GlassButton label="LEVELS" glyph={'\u25A6'} tone="danger" onPress={onExit} />
      </Dialog>

      {/* Fell off */}
      <Dialog visible={snapshot.status === 'fallen'} title="FELL OFF!" testID="failed-modal">
        <Text style={s.dialogText}>No problem. Take that move back or start over.</Text>
        <GoldButton label="UNDO LAST MOVE" glyph={'\u21B6'} onPress={handleUndo} />
        <GlassButton label="RESTART LEVEL" glyph={'\u27F3'} onPress={handleRestart} />
      </Dialog>

      {/* Level complete */}
      <Dialog visible={snapshot.status === 'won'} title="LEVEL COMPLETE" testID="complete-modal">
        <View style={s.center}>
          <Stars count={snapshot.stars} size={40} />
        </View>
        <Text style={s.dialogText}>
          {snapshot.moveCount} MOVES {'\u2022'} PAR {level.par}
        </Text>
        {onNextLevel ? <GoldButton label="NEXT LEVEL" glyph={'\u25B6'} onPress={onNextLevel} /> : null}
        <View style={s.pair}>
          <GlassButton label="REPLAY" glyph={'\u27F3'} onPress={handleRestart} style={s.half} />
          <GlassButton label="LEVELS" glyph={'\u25A6'} onPress={onExit} style={s.half} />
        </View>
      </Dialog>
    </Screen>
  );
};

const s = StyleSheet.create({
  row: { flex: 1, flexDirection: 'row', gap: 12 },
  boardContainer: { flex: 1, borderRadius: 22, overflow: 'hidden' },
  rail: { width: 176, justifyContent: 'space-between', paddingVertical: 2 },
  info: {
    backgroundColor: ui.glass,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ui.line,
    padding: 12,
    gap: 6,
  },
  lvl: { color: ui.gold, fontSize: 13, fontWeight: '900', letterSpacing: 2 },
  movesRow: { flexDirection: 'row', alignItems: 'baseline' },
  moves: { color: ui.cream, fontSize: 34, fontWeight: '900' },
  par: { color: ui.dim, fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  group: { gap: 8 },
  pair: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  half: { flex: 1 },
  demoTitle: { color: ui.ok, fontSize: 12, fontWeight: '900', letterSpacing: 2, textAlign: 'center' },
  speed: { color: ui.gold, fontSize: 12, fontWeight: '900', letterSpacing: 2, textAlign: 'center' },
  deadBanner: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    backgroundColor: 'rgba(120,10,40,0.88)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ui.danger,
    padding: 10,
  },
  deadBannerText: { color: '#fff', fontSize: 14, fontWeight: '800', textAlign: 'center' },
  dialogText: { color: ui.cream, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  center: { alignItems: 'center' },
});
