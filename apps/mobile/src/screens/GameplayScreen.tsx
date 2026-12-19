import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { MoveChar } from '@blockgame/core';
import { Dialog, GlassButton, GoldButton, Screen, Stars, ui } from '../ui/kit.js';
import { playUi } from '../platform/uiSound.js';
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
  const [fellReason, setFellReason] = useState<'edge' | 'glass'>('edge');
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
    if (outcome.snapshot.status === 'fallen') {
      const glass = outcome.events.some((e) => e.startsWith('crack:'));
      setFellReason(glass ? 'glass' : 'edge');
      playUi(glass ? 'fell_glass' : 'fell_edge');
    }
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
  const parState = snapshot.moveCount < level.par ? 'Under' : snapshot.moveCount === level.par ? 'At par' : 'Over';
  const parColor = parState === 'Under' ? ui.ok : parState === 'At par' ? ui.gold : ui.danger;
  const deadEnd = activeHint && activeHint.status === 'dead' && !demo;
  const WORD: Record<string, string> = { L: 'left', R: 'right', U: 'up', D: 'down', S: 'swap' };
  const ARROW: Record<string, string> = { L: '\u2190', R: '\u2192', U: '\u2191', D: '\u2193', S: '\u21C4' };
  const hintBanner =
    activeHint && activeHint.status === 'solvable' && !demo
      ? activeHint.tier === 'next_move'
        ? `Roll ${WORD[activeHint.nextMove] ?? activeHint.nextMove}`
        : `Next moves ${activeHint.moves.map((m) => ARROW[m] ?? m).join(' ')}`
      : null;

  const Pill: React.FC<{ id: string; label: string; glyph: string; onPress: () => void; disabled?: boolean; accent?: boolean }> = ({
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
      <Text style={s.actionGlyph}>{glyph}</Text>
      <Text style={s.actionLabel}>{label}</Text>
    </Pressable>
  );

  return (
    <Screen variant="play">
      {/* 3D board: untouched component, now full-bleed behind the HUD */}
      <View style={StyleSheet.absoluteFill}>
        <BoardView
          compiledLevel={controller.compiled}
          state={demo ? demo.states[demoIdx]! : snapshot.state}
          hintOverlay={demo ? null : activeHint}
          onSwipeMove={handleMove}
          snapToken={snapToken}
          swipeEnabled={!demo}
        />
      </View>

      {/* Banners */}
      {deadEnd ? (
        <View style={[s.banner, s.bannerDead]} testID="dead-end-banner">
          <Text style={s.bannerText}>{'\u26A0'} Dead end. Undo or restart.</Text>
        </View>
      ) : hintBanner ? (
        <Pressable style={s.banner} onPress={() => setActiveHint(null)} testID="hint-banner">
          <Text style={s.bannerText}>{'\u2726'} Hint {'\u00b7'} {hintBanner}  {'\u2715'}</Text>
        </Pressable>
      ) : null}
      {demo ? (
        <View style={[s.banner, s.bannerWatch]} testID="hint-player">
          <Text style={s.bannerText}>{'\u25B6'} Watching solution {'\u00b7'} step {demoIdx} of {demo.moves.length}</Text>
        </View>
      ) : null}

      {/* Top row */}
      <View style={s.topRow} pointerEvents="box-none">
        <View style={s.topLeft}>
          <Pressable onPress={() => { playUi('ui_tap'); setPaused(true); }} style={s.round} testID="hud-pause" accessibilityLabel="Pause">
            <Text style={s.roundGlyph}>{'\u275A\u275A'}</Text>
          </Pressable>
          <View>
            <Text style={s.lvl}>Level {level.id}</Text>
            <Text style={s.world}>World {level.chapter} {'\u00b7'} {level.chapterName}</Text>
          </View>
        </View>
        <View style={s.movesPill} testID="moves-pill">
          <View style={s.movesMetric}>
            <Text style={[s.movesNum, over && { color: ui.danger }]}>{snapshot.moveCount}</Text>
            <Text style={s.movesLabel}>{snapshot.moveCount === 1 ? 'move' : 'moves'}</Text>
          </View>
          <View style={s.divider} />
          <View style={{ gap: 3 }}>
            <Text style={s.parText}>Par {level.par}</Text>
            <View style={[s.parBadge, { borderColor: parColor }]}>
              <View style={[s.parDot, { backgroundColor: parColor }]} />
              <Text style={[s.parBadgeText, { color: parColor }]}>{parState}</Text>
            </View>
          </View>
        </View>
      </View>

      {/* Bottom row */}
      <View style={s.bottomRow} pointerEvents="box-none">
        {demo ? (
          <View style={s.transport} testID="hint-transport">
            <Pressable onPress={() => { playUi('ui_tap_soft'); stepSpeed(-1); }} style={s.tBtn} testID="demo-slower"><Text style={s.tGlyph}>{'\u25C0\u25C0'}</Text></Pressable>
            <Text style={s.speed}>{demoSpeed}x</Text>
            <Pressable onPress={() => { playUi('ui_tap_soft'); stepSpeed(1); }} style={s.tBtn} testID="demo-faster"><Text style={s.tGlyph}>{'\u25B6\u25B6'}</Text></Pressable>
            <View style={s.tDivider} />
            <Pressable onPress={() => { setDemoPlaying(false); demoSeek(demoIdx - 1); }} style={s.tBtn} testID="demo-back"><Text style={s.tGlyph}>{'\u2039'}</Text></Pressable>
            <Pressable
              testID="demo-play"
              onPress={() => {
                playUi('ui_tap_soft');
                if (!demoPlaying && demoIdx >= demo.moves.length) demoSeek(0);
                setDemoPlaying(!demoPlaying);
              }}
              style={[s.tBtn, s.tPlay]}
            >
              <Text style={[s.tGlyph, { color: '#fff' }]}>{demoPlaying ? '\u275A\u275A' : demoIdx >= demo.moves.length ? '\u21BB' : '\u25B6'}</Text>
            </Pressable>
            <Pressable onPress={() => { setDemoPlaying(false); demoSeek(demoIdx + 1); }} style={s.tBtn} testID="demo-forward"><Text style={s.tGlyph}>{'\u203a'}</Text></Pressable>
            <View style={s.tDivider} />
            <Text style={s.progressText}>{demoIdx}/{demo.moves.length}</Text>
            <Pressable onPress={closeDemo} style={s.tClose} testID="demo-close"><Text style={s.tCloseText}>Close</Text></Pressable>
          </View>
        ) : (
          <>
            <View style={s.group}>
              <Pill id="control-undo" label="Undo" glyph={'\u21B6'} onPress={handleUndo} disabled={!snapshot.canUndo} />
              <Pill id="control-restart" label="Restart" glyph={'\u27F3'} onPress={handleRestart} />
            </View>
            <View style={s.group}>
              {snapshot.canSwap ? <Pill id="control-swap" label="Swap" glyph={'\u21C4'} onPress={() => handleMove('S')} /> : null}
              <Pill id="hud-hint" label="Hint" glyph={'\u2726'} onPress={() => setHintPanelOpen(true)} accent />
            </View>
          </>
        )}
      </View>

      {/* Hints */}
      <Dialog visible={hintPanelOpen} title="Need a hint?" kicker="HINTS" testID="hint-panel-modal" onRequestClose={() => setHintPanelOpen(false)}>
        <GlassButton label="Next move" onPress={() => handleRequestHint('next_move')} testID="hint-next-move" />
        <GlassButton label="Next 3 moves" onPress={() => handleRequestHint('next_3_moves')} testID="hint-next-3" />
        <GoldButton label="Watch solution" sub="Video from here" glyph={'\u25B6'} onPress={() => handleRequestHint('full_solution')} testID="hint-watch" />
        <Text style={s.reassure}>Hints never cost coins or stars.</Text>
        <GlassButton label="Close" onPress={() => setHintPanelOpen(false)} />
      </Dialog>

      {/* Pause */}
      <Dialog visible={paused} title="Paused" kicker={`LEVEL ${level.id} \u00b7 WORLD ${level.chapter}`} testID="pause-modal" onRequestClose={() => setPaused(false)}>
        <GoldButton label="Resume" glyph={'\u25B6'} onPress={() => setPaused(false)} testID="pause-resume" />
        <View style={s.pair}>
          <GlassButton label="Restart" onPress={handleRestart} style={s.half} testID="pause-restart" />
          <GlassButton label="Levels" onPress={onExit} style={s.half} testID="pause-levels" />
        </View>
      </Dialog>

      {/* Fell off */}
      <Dialog visible={snapshot.status === 'fallen'} title="Fell off" kicker={fellReason === 'glass' ? 'GLASS SHATTERED' : 'OFF THE EDGE'} testID="failed-modal">
        <Text style={s.dialogText}>
          {snapshot.moveCount} moves {'\u00b7'} par {level.par}
        </Text>
        <View style={s.reason}>
          <Text style={s.reasonHead}>{fellReason === 'glass' ? 'Glass breaks under a standing block' : 'The block rolled past the edge'}</Text>
          <Text style={s.reasonSub}>{fellReason === 'glass' ? 'Lay the block down to cross glass tiles safely.' : 'Take that move back and try another direction.'}</Text>
        </View>
        <GoldButton label="Undo last move" glyph={'\u21B6'} onPress={handleUndo} testID="fell-undo" />
        <View style={s.pair}>
          <GlassButton label="Restart" onPress={handleRestart} style={s.half} testID="fell-restart" />
          <GlassButton label="Levels" onPress={onExit} style={s.half} testID="fell-levels" />
        </View>
      </Dialog>

      {/* Level complete */}
      <Dialog visible={snapshot.status === 'won'} title="Level complete" kicker={`LEVEL ${level.id} CLEARED`} testID="complete-modal">
        <View style={s.center}>
          <Stars count={snapshot.stars} size={40} />
        </View>
        <View style={s.statsRow}>
          <View style={s.stat}><Text style={s.statVal}>{snapshot.moveCount}</Text><Text style={s.statLabel}>Moves used</Text></View>
          <View style={s.stat}><Text style={s.statVal}>{level.par}</Text><Text style={s.statLabel}>Par</Text></View>
        </View>
        {onNextLevel ? <GoldButton label="Next level" glyph={'\u25B6'} onPress={onNextLevel} testID="complete-next" /> : null}
        <View style={s.pair}>
          <GlassButton label="Replay" onPress={handleRestart} style={s.half} testID="complete-replay" />
          <GlassButton label="Levels" onPress={onExit} style={s.half} testID="complete-levels" />
        </View>
      </Dialog>
    </Screen>
  );
};

const glass = { backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.line } as const;

const s = StyleSheet.create({
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', ...glass },
  roundGlyph: { color: ui.cream, fontSize: 13, fontWeight: '900' },
  lvl: { color: ui.cream, fontSize: 16, fontWeight: '700' },
  world: { color: ui.dim, fontSize: 11, fontWeight: '500' },
  movesPill: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 999, ...glass },
  movesMetric: { alignItems: 'center' },
  movesNum: { color: ui.cream, fontSize: 24, fontWeight: '800', lineHeight: 26 },
  movesLabel: { color: ui.muted, fontSize: 10, fontWeight: '600' },
  divider: { width: 1, alignSelf: 'stretch', backgroundColor: ui.lineSoft },
  parText: { color: ui.dim, fontSize: 12, fontWeight: '700' },
  parBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  parDot: { width: 6, height: 6, borderRadius: 3 },
  parBadgeText: { fontSize: 10.5, fontWeight: '700' },
  bottomRow: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  group: { flexDirection: 'row', gap: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 48, paddingHorizontal: 18, borderRadius: 999, ...glass },
  actionAccent: { borderColor: 'rgba(236,47,107,0.6)', backgroundColor: 'rgba(236,47,107,0.22)' },
  actionGlyph: { color: ui.cream, fontSize: 15, fontWeight: '700' },
  actionLabel: { color: ui.cream, fontSize: 13.5, fontWeight: '700' },
  banner: { position: 'absolute', top: 14, alignSelf: 'center', minHeight: 36, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, ...glass },
  bannerDead: { borderColor: 'rgba(255,92,114,0.6)', backgroundColor: 'rgba(60,16,26,0.9)' },
  bannerWatch: { borderColor: 'rgba(94,230,184,0.5)' },
  bannerText: { color: ui.cream, fontSize: 12.5, fontWeight: '600' },
  transport: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'center', marginHorizontal: 'auto', paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, ...glass },
  tBtn: { minWidth: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.07)' },
  tPlay: { backgroundColor: '#ec2f6b' },
  tGlyph: { color: ui.cream, fontSize: 13, fontWeight: '800' },
  tDivider: { width: 1, height: 26, backgroundColor: ui.lineSoft },
  speed: { color: ui.cream, fontSize: 12.5, fontWeight: '700', minWidth: 34, textAlign: 'center' },
  progressText: { color: ui.dim, fontSize: 12.5, fontWeight: '700', minWidth: 40, textAlign: 'center' },
  tClose: { minHeight: 44, paddingHorizontal: 14, borderRadius: 999, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,92,114,0.5)' },
  tCloseText: { color: '#ff99a8', fontSize: 13, fontWeight: '700' },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  reassure: { color: ui.muted, fontSize: 11.5, textAlign: 'center' },
  dialogText: { color: ui.dim, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  reason: { padding: 12, borderRadius: 16, backgroundColor: 'rgba(255,92,114,0.09)', borderWidth: 1, borderColor: 'rgba(255,92,114,0.3)', gap: 3 },
  reasonHead: { color: '#ffd6dd', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  reasonSub: { color: ui.dim, fontSize: 12, textAlign: 'center' },
  center: { alignItems: 'center' },
  statsRow: { flexDirection: 'row', gap: 10 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.045)', borderWidth: 1, borderColor: ui.lineSoft },
  statVal: { color: ui.cream, fontSize: 22, fontWeight: '800' },
  statLabel: { color: ui.muted, fontSize: 11, fontWeight: '600' },
});
