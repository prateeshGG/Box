import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassButton, Pill, ProgressBar, Screen, Stars, ui } from '../ui/kit.js';
import { playUi } from '../platform/uiSound.js';
import type { LevelData } from '../types/level.js';
import type { PlayerProgressState } from '../storage/progressStore.js';

export interface ChapterMapScreenProps {
  readonly levels: readonly LevelData[];
  readonly progress: PlayerProgressState;
  readonly initialChapter?: number;
  readonly onPlayLevel: (level: LevelData) => void;
  readonly onBack: () => void;
}

const Tile: React.FC<{
  readonly lv: LevelData;
  readonly stars: number;
  readonly unlocked: boolean;
  readonly current: boolean;
  readonly shake: number;
  readonly onPress: () => void;
}> = ({ lv, stars, unlocked, current, shake, onPress }) => {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (shake === 0) return;
    Animated.sequence([-6, 6, -4, 4, 0].map((v) => Animated.timing(x, { toValue: v, duration: 45, useNativeDriver: true }))).start();
  }, [shake, x]);

  return (
    <Animated.View style={[s.tileWrap, { transform: [{ translateX: x }] }]}>
      <Pressable
        onPress={onPress}
        testID={`level-tile-${lv.id}`}
        style={({ pressed }) => [s.tilePress, pressed && { opacity: 0.88 }]}
      >
        {current ? (
          <LinearGradient
            colors={['#ff4f87', '#ec2f6b', '#b3194c']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[s.tile, s.tileNext]}
          >
            <Text style={[s.tileNum, { color: '#ffffff' }]}>{lv.id}</Text>
            <View style={s.playPill}>
              <Text style={s.playText}>{'\u25B6'} PLAY</Text>
            </View>
          </LinearGradient>
        ) : (
          <View style={[s.tile, stars > 0 && s.tileDone, !unlocked && s.tileLocked]}>
            <Text style={[s.tileNum, !unlocked && s.tileNumLocked]}>{lv.id}</Text>
            {unlocked ? (
              <Stars count={stars} size={13} />
            ) : (
              <Text style={s.lock}>{'\u{1F512}'}</Text>
            )}
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
};

/** Levels screen: worlds on the left rail, the selected world's 10 levels (5 x 2) on the right (ditto level_select.html). */
export const ChapterMapScreen: React.FC<ChapterMapScreenProps> = ({ levels, progress, initialChapter, onPlayLevel, onBack }) => {
  const chapters = useMemo(() => {
    const out: Array<{ n: number; name: string; stars: number; total: number; unlocked: boolean; first: number; last: number; items: LevelData[] }> = [];
    for (let c = 1; c <= 10; c++) {
      const items = levels.filter((lv) => lv.chapter === c);
      out.push({
        n: c,
        name: items[0]?.chapterName ?? `World ${c}`,
        stars: items.reduce((sum, lv) => sum + (progress.levelProgress[String(lv.id)]?.stars ?? 0), 0),
        total: items.length * 3,
        unlocked: c <= progress.unlockedChapter,
        first: items[0]?.id ?? (c - 1) * 10 + 1,
        last: items[items.length - 1]?.id ?? c * 10,
        items,
      });
    }
    return out;
  }, [levels, progress]);

  const current = levels.find((l) => l.id === progress.unlockedLevelId)?.chapter ?? 1;
  const [sel, setSel] = useState<number>(initialChapter ?? current);
  const [shake, setShake] = useState<{ id: number; n: number }>({ id: 0, n: 0 });
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const ch = chapters[sel - 1]!;
  const totalStars = chapters.reduce((a, c) => a + c.stars, 0);
  const openWorlds = chapters.filter((c) => c.unlocked).length;
  const cleared = ch.items.filter((lv) => (progress.levelProgress[String(lv.id)]?.stars ?? 0) > 0).length;
  const nextUnlocked = (dir: -1 | 1): number | null => {
    const n = sel + dir;
    return n >= 1 && n <= 10 && chapters[n - 1]!.unlocked ? n : null;
  };
  const say = (m: string): void => {
    setToast(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2200);
  };
  const jumpTarget = levels.find((l) => l.id === progress.unlockedLevelId);

  return (
    <Screen variant="map">
      {/* Top Bar: ‹ Home + LEVELS | Coins + Stars */}
      <View style={s.top}>
        <Pressable
          onPress={() => {
            playUi('ui_tap');
            onBack();
          }}
          style={s.back}
          testID="chapters-back-button"
        >
          <Text style={s.backGlyph}>{'\u2039'}</Text>
          <Text style={s.backText}>Home</Text>
        </Pressable>
        <Text style={s.title}>LEVELS</Text>
        <View style={{ flex: 1 }} />
        <View style={s.topRight}>
          <Pill glyph={'\u25CF'} value={String(progress.coins)} />
          <Pill glyph={'\u2605'} value={String(totalStars)} suffix=" / 300" color={ui.star} />
        </View>
      </View>

      {/* Main Landscape Workspace: Left Worlds Rail + Right Levels Panel */}
      <View style={s.body}>
        <View style={s.railPanel}>
          <View style={s.railHead}>
            <Text style={s.railHeading}>WORLDS</Text>
            <Text style={s.railCount}>{openWorlds} / 10 open</Text>
          </View>
          <ScrollView style={s.railScroll} contentContainerStyle={s.railInner} showsVerticalScrollIndicator={false}>
            {chapters.map((c) => {
              const active = c.n === sel;
              const numStr = String(c.n).padStart(2, '0');
              return (
                <Pressable
                  key={c.n}
                  onPress={() => {
                    if (!c.unlocked) {
                      playUi('locked_knock');
                      say(`Clear World ${c.n - 1} to unlock ${c.name}`);
                      return;
                    }
                    playUi('ui_tap');
                    setSel(c.n);
                  }}
                  testID={`chapter-card-${c.n}`}
                  style={[s.railItem, active && s.railActive, !c.unlocked && s.railLocked]}
                >
                  <Text style={[s.railNum, active && { color: ui.pink }]}>{numStr}</Text>
                  <Text style={[s.railName, active && { color: '#ffffff' }]} numberOfLines={1}>
                    {c.name}
                  </Text>
                  {c.unlocked ? (
                    <Text style={[s.railStars, active && { color: ui.star }]}>
                      {'\u2605'} {c.stars}/{c.total}
                    </Text>
                  ) : (
                    <Text style={s.railLock}>{'\u{1F512}'}</Text>
                  )}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={s.mainPanel}>
          <View style={s.banner}>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={s.kickerRow}>
                <Text style={s.kicker}>WORLD {ch.n}</Text>
                <Text style={s.kickerRange}>
                  {'\u00b7'} Levels {ch.first}{'\u2013'}{ch.last}
                </Text>
              </View>
              <Text style={s.worldName} numberOfLines={1}>
                {ch.name}
              </Text>
            </View>
            <View style={s.worldStars}>
              <Text style={s.worldStarsText}>
                {'\u2605'} {ch.stars} / {ch.total}
              </Text>
            </View>
            {([-1, 1] as const).map((d) => {
              const t = nextUnlocked(d);
              return (
                <Pressable
                  key={d}
                  disabled={t === null}
                  onPress={() => {
                    if (t !== null) {
                      playUi('ui_tap');
                      setSel(t);
                    }
                  }}
                  style={[s.arrow, t === null && { opacity: 0.3 }]}
                  testID={`world-${d < 0 ? 'prev' : 'next'}`}
                >
                  <Text style={s.arrowGlyph}>{d < 0 ? '\u2039' : '\u203a'}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={s.grid}>
            {[ch.items.slice(0, 5), ch.items.slice(5, 10)].map((row, rowIdx) => (
              <View key={rowIdx} style={s.gridRow}>
                {row.map((lv) => {
                  const unlocked = lv.id <= progress.unlockedLevelId;
                  const stars = progress.levelProgress[String(lv.id)]?.stars ?? 0;
                  return (
                    <Tile
                      key={lv.id}
                      lv={lv}
                      stars={stars}
                      unlocked={unlocked}
                      current={lv.id === progress.unlockedLevelId}
                      shake={shake.id === lv.id ? shake.n : 0}
                      onPress={() => {
                        if (unlocked) {
                          playUi('play_chord');
                          onPlayLevel(lv);
                          return;
                        }
                        playUi('locked_knock');
                        setShake((p) => ({ id: lv.id, n: p.n + 1 }));
                        say(`Clear level ${progress.unlockedLevelId} to unlock level ${lv.id}`);
                      }}
                    />
                  );
                })}
              </View>
            ))}
          </View>

          <View style={s.footer}>
            <View style={{ flex: 1 }}>
              <ProgressBar ratio={ch.items.length ? cleared / ch.items.length : 0} height={5} />
            </View>
            <Text style={s.footText}>
              {cleared} of {ch.items.length} levels cleared
            </Text>
            {jumpTarget && jumpTarget.chapter !== sel ? (
              <GlassButton label={`Jump to ${jumpTarget.id}`} onPress={() => onPlayLevel(jumpTarget)} testID="levels-jump" />
            ) : null}
          </View>
        </View>
      </View>

      {toast ? (
        <View style={s.toast} testID="levels-toast">
          <Text style={s.toastText}>{toast}</Text>
        </View>
      ) : null}
    </Screen>
  );
};

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  backGlyph: { color: ui.dim, fontSize: 22, marginTop: -3 },
  backText: { color: ui.cream, fontSize: 13, fontWeight: '600' },
  title: { color: ui.cream, fontSize: 16, fontWeight: '700', letterSpacing: 2.8 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  body: { flex: 1, flexDirection: 'row', gap: 12 },
  railPanel: {
    width: 204,
    borderRadius: 18,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    padding: 10,
    gap: 8,
  },
  railHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  railHeading: { color: ui.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1.2 },
  railCount: { color: ui.dim, fontSize: 10.5, fontWeight: '600' },
  railScroll: { flex: 1 },
  railInner: { gap: 4, paddingBottom: 4 },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  railActive: {
    backgroundColor: 'rgba(236, 47, 107, 0.16)',
    borderColor: 'rgba(236, 47, 107, 0.52)',
  },
  railLocked: { opacity: 0.48 },
  railNum: { color: ui.muted, fontSize: 11.5, fontWeight: '700', width: 20 },
  railName: { flex: 1, color: ui.cream, fontSize: 12.5, fontWeight: '600' },
  railStars: { color: ui.dim, fontSize: 11, fontWeight: '700' },
  railLock: { fontSize: 11, opacity: 0.7 },
  mainPanel: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    padding: 14,
    gap: 11,
  },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  kickerRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { color: ui.pink, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  kickerRange: { color: ui.muted, fontSize: 10.5, fontWeight: '600' },
  worldName: { color: ui.cream, fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  worldStars: {
    paddingHorizontal: 11,
    minHeight: 32,
    borderRadius: 999,
    backgroundColor: 'rgba(244, 196, 98, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(244, 196, 98, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  worldStarsText: { color: '#ffe299', fontSize: 12, fontWeight: '700' },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowGlyph: { color: ui.cream, fontSize: 20, marginTop: -2 },
  grid: { flex: 1, gap: 8 },
  gridRow: { flex: 1, flexDirection: 'row', gap: 8 },
  tileWrap: { flex: 1 },
  tilePress: { flex: 1 },
  tile: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  tileDone: { borderColor: 'rgba(255, 255, 255, 0.16)', backgroundColor: 'rgba(255, 255, 255, 0.065)' },
  tileNext: {
    borderColor: 'rgba(255, 178, 204, 0.58)',
    borderWidth: 1.5,
    shadowColor: '#ec2f6b',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.42,
    shadowRadius: 12,
    elevation: 8,
  },
  tileLocked: { backgroundColor: 'rgba(11, 15, 25, 0.56)', borderColor: 'rgba(255, 255, 255, 0.06)' },
  tileNum: { color: ui.cream, fontSize: 20, fontWeight: '800' },
  tileNumLocked: { color: 'rgba(165, 177, 202, 0.35)' },
  playPill: {
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
  },
  playText: { color: '#ffffff', fontSize: 9.5, fontWeight: '800', letterSpacing: 0.6 },
  lock: { fontSize: 12, opacity: 0.45 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  footText: { color: ui.dim, fontSize: 11.5, fontWeight: '600' },
  toast: {
    position: 'absolute',
    top: 6,
    alignSelf: 'center',
    minHeight: 38,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(14, 19, 34, 0.96)',
    borderWidth: 1,
    borderColor: ui.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastText: { color: ui.cream, fontSize: 12.5, fontWeight: '600' },
});
