import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
        style={({ pressed }) => [s.tile, stars > 0 && s.tileDone, current && s.tileNext, !unlocked && s.tileLocked, pressed && { opacity: 0.85 }]}
      >
        {unlocked ? (
          <>
            <Text style={s.tileNum}>{lv.id}</Text>
            {current ? <View style={s.playPill}><Text style={s.playText}>Play</Text></View> : <Stars count={stars} size={14} />}
          </>
        ) : (
          <Text style={s.lock}>{'\u{1F512}'}</Text>
        )}
      </Pressable>
    </Animated.View>
  );
};

/** Levels screen: worlds on the left rail, the selected world's 10 levels (5 x 2) on the right. */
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
      <View style={s.top}>
        <Pressable onPress={() => { playUi('ui_tap'); onBack(); }} style={s.back} testID="chapters-back-button">
          <Text style={s.backGlyph}>{'\u2039'}</Text>
          <Text style={s.backText}>Back</Text>
        </Pressable>
        <View>
          <Text style={s.title}>Levels</Text>
          <Text style={s.sub}>{totalStars} / 300 stars</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Pill glyph={'\u25CF'} value={String(progress.coins)} />
      </View>

      <View style={s.body}>
        <ScrollView style={s.rail} contentContainerStyle={s.railInner} showsVerticalScrollIndicator={false}>
          {chapters.map((c) => {
            const active = c.n === sel;
            return (
              <Pressable
                key={c.n}
                onPress={() => {
                  if (!c.unlocked) { playUi('locked_knock'); say(`Clear World ${c.n - 1} to unlock ${c.name}`); return; }
                  playUi('ui_tap'); setSel(c.n);
                }}
                testID={`chapter-card-${c.n}`}
                style={[s.railItem, active && s.railActive, !c.unlocked && s.railLocked]}
              >
                <View style={[s.badge, active && s.badgeActive]}>
                  <Text style={[s.badgeText, active && { color: '#fff' }]}>{c.unlocked ? c.n : '\u{1F512}'}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[s.railName, active && { color: '#fff' }]} numberOfLines={1}>{c.name}</Text>
                  <Text style={s.railStars} numberOfLines={1}>Levels {c.first}{'\u2013'}{c.last} {'\u00b7'} {'\u2605'} {c.stars}/{c.total}</Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={s.main}>
          <View style={s.banner}>
            <View style={{ flex: 1 }}>
              <Text style={s.kicker}>WORLD {ch.n} {'\u00b7'} LEVELS {ch.first}{'\u2013'}{ch.last}</Text>
              <Text style={s.worldName} numberOfLines={1}>{ch.name}</Text>
            </View>
            <View style={s.worldStars}><Text style={s.worldStarsText}>{'\u2605'} {ch.stars}/{ch.total}</Text></View>
            {([-1, 1] as const).map((d) => {
              const t = nextUnlocked(d);
              return (
                <Pressable key={d} disabled={t === null} onPress={() => { if (t !== null) { playUi('ui_tap'); setSel(t); } }} style={[s.arrow, t === null && { opacity: 0.3 }]} testID={`world-${d < 0 ? 'prev' : 'next'}`}>
                  <Text style={s.arrowGlyph}>{d < 0 ? '\u2039' : '\u203a'}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={s.grid}>
            {ch.items.map((lv) => {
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
                    if (unlocked) { playUi('ui_tap'); onPlayLevel(lv); return; }
                    playUi('locked_knock');
                    setShake((p) => ({ id: lv.id, n: p.n + 1 }));
                    say(`Clear level ${progress.unlockedLevelId} to unlock level ${lv.id}`);
                  }}
                />
              );
            })}
          </View>

          <View style={s.footer}>
            <View style={{ flex: 1, gap: 5 }}>
              <Text style={s.footText}>{cleared} of {ch.items.length} cleared</Text>
              <ProgressBar ratio={ch.items.length ? cleared / ch.items.length : 0} />
            </View>
            {jumpTarget ? (
              <GlassButton label={`Jump to Level ${jumpTarget.id}`} onPress={() => onPlayLevel(jumpTarget)} testID="levels-jump" />
            ) : null}
          </View>
        </View>
      </View>

      {toast ? (
        <View style={s.toast} testID="levels-toast"><Text style={s.toastText}>{toast}</Text></View>
      ) : null}
    </Screen>
  );
};

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: 14, borderRadius: 999, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.line },
  backGlyph: { color: ui.dim, fontSize: 24, marginTop: -3 },
  backText: { color: ui.cream, fontSize: 13.5, fontWeight: '600' },
  title: { color: ui.cream, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  sub: { color: ui.muted, fontSize: 12, fontWeight: '600' },
  body: { flex: 1, flexDirection: 'row', gap: 14 },
  rail: { width: 230, flexGrow: 0 },
  railInner: { gap: 8, paddingBottom: 8 },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 16, backgroundColor: ui.glassSoft, borderWidth: 1, borderColor: ui.lineSoft },
  railActive: { backgroundColor: 'rgba(236,47,107,0.18)', borderColor: 'rgba(236,47,107,0.55)' },
  railLocked: { opacity: 0.55 },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.09)', alignItems: 'center', justifyContent: 'center' },
  badgeActive: { backgroundColor: '#ec2f6b' },
  badgeText: { color: ui.cream, fontSize: 15, fontWeight: '700' },
  railName: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  railStars: { color: ui.muted, fontSize: 10.5, fontWeight: '600', marginTop: 2 },
  main: { flex: 1, gap: 10 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 18, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.lineSoft },
  kicker: { color: ui.pink, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  worldName: { color: ui.cream, fontSize: 19, fontWeight: '700', letterSpacing: -0.3 },
  worldStars: { paddingHorizontal: 12, minHeight: 34, borderRadius: 999, backgroundColor: 'rgba(244,196,98,0.12)', borderWidth: 1, borderColor: 'rgba(244,196,98,0.3)', alignItems: 'center', justifyContent: 'center' },
  worldStarsText: { color: '#ffe299', fontSize: 12.5, fontWeight: '700' },
  arrow: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.07)', borderWidth: 1, borderColor: ui.lineSoft, alignItems: 'center', justifyContent: 'center' },
  arrowGlyph: { color: ui.cream, fontSize: 22, marginTop: -2 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 9, alignContent: 'stretch' },
  tileWrap: { width: '18.6%', flexGrow: 1, minHeight: 64 },
  tile: { flex: 1, borderRadius: 16, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.lineSoft, alignItems: 'center', justifyContent: 'center', gap: 4 },
  tileDone: { borderColor: ui.line },
  tileNext: { borderColor: 'rgba(255,79,135,0.8)', borderWidth: 1.5, backgroundColor: 'rgba(236,47,107,0.16)' },
  tileLocked: { opacity: 0.5 },
  tileNum: { color: ui.cream, fontSize: 22, fontWeight: '800' },
  playPill: { paddingHorizontal: 12, paddingVertical: 3, borderRadius: 999, backgroundColor: '#ec2f6b' },
  playText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  lock: { fontSize: 18 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  footText: { color: ui.dim, fontSize: 12, fontWeight: '600' },
  toast: { position: 'absolute', top: 6, alignSelf: 'center', minHeight: 40, paddingHorizontal: 16, borderRadius: 999, backgroundColor: 'rgba(14,19,34,0.96)', borderWidth: 1, borderColor: ui.line, alignItems: 'center', justifyContent: 'center' },
  toastText: { color: ui.cream, fontSize: 12.5, fontWeight: '600' },
});
