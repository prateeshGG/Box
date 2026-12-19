import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pill, Screen, Stars, TopBar, ui } from '../ui/kit.js';
import { playFeedback } from '../platform/feedback.js';
import type { LevelData } from '../types/level.js';
import type { PlayerProgressState } from '../storage/progressStore.js';

export interface ChapterMapScreenProps {
  readonly levels: readonly LevelData[];
  readonly progress: PlayerProgressState;
  readonly initialChapter?: number;
  readonly onPlayLevel: (level: LevelData) => void;
  readonly onBack: () => void;
}

/** Levels screen: chapters on the left rail, the selected chapter's levels on the right. */
export const ChapterMapScreen: React.FC<ChapterMapScreenProps> = ({
  levels,
  progress,
  initialChapter,
  onPlayLevel,
  onBack,
}) => {
  const chapters = useMemo(() => {
    const out: Array<{ n: number; name: string; stars: number; total: number; unlocked: boolean; items: LevelData[] }> = [];
    for (let c = 1; c <= 10; c++) {
      const items = levels.filter((lv) => lv.chapter === c);
      out.push({
        n: c,
        name: items[0]?.chapterName ?? `Chapter ${c}`,
        stars: items.reduce((sum, lv) => sum + (progress.levelProgress[String(lv.id)]?.stars ?? 0), 0),
        total: items.length * 3,
        unlocked: c <= progress.unlockedChapter,
        items,
      });
    }
    return out;
  }, [levels, progress]);

  const current = levels.find((l) => l.id === progress.unlockedLevelId)?.chapter ?? 1;
  const [sel, setSel] = useState<number>(initialChapter ?? current);
  const ch = chapters[sel - 1]!;
  const totalStars = chapters.reduce((a, c) => a + c.stars, 0);

  return (
    <Screen variant="map">
      <TopBar
        title="LEVELS"
        subtitle={`${totalStars} / 300 STARS`}
        onBack={onBack}
        backTestID="chapters-back-button"
        right={<Pill glyph={'\u25CF'} value={String(progress.coins)} />}
      />
      <View style={s.body}>
        <ScrollView style={s.rail} contentContainerStyle={s.railInner} showsVerticalScrollIndicator={false}>
          {chapters.map((c) => {
            const active = c.n === sel;
            return (
              <Pressable
                key={c.n}
                disabled={!c.unlocked}
                onPress={() => {
                  playFeedback('tap');
                  setSel(c.n);
                }}
                testID={`chapter-card-${c.n}`}
                style={[s.railItem, active && s.railActive, !c.unlocked && s.locked]}
              >
                <View style={[s.badge, active && s.badgeActive]}>
                  <Text style={[s.badgeText, active && { color: '#2a1500' }]}>{c.unlocked ? c.n : '\u{1F512}'}</Text>
                </View>
                <View style={s.flex}>
                  <Text style={[s.railName, active && { color: ui.gold }]} numberOfLines={1}>
                    {c.name}
                  </Text>
                  <Text style={s.railStars}>
                    {'\u2605'} {c.stars}/{c.total}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={s.main}>
          <Text style={s.chTitle} numberOfLines={1}>
            CHAPTER {ch.n} {'\u2022'} {ch.name.toUpperCase()}
          </Text>
          <View style={s.grid}>
            {ch.items.map((lv) => {
              const unlocked = lv.id <= progress.unlockedLevelId;
              const stars = progress.levelProgress[String(lv.id)]?.stars ?? 0;
              const next = lv.id === progress.unlockedLevelId;
              return (
                <Pressable
                  key={lv.id}
                  disabled={!unlocked}
                  onPress={() => onPlayLevel(lv)}
                  testID={`level-tile-${lv.id}`}
                  style={({ pressed }) => [
                    s.tile,
                    stars > 0 && s.tileDone,
                    next && s.tileNext,
                    !unlocked && s.locked,
                    pressed && { transform: [{ translateY: 2 }] },
                  ]}
                >
                  {unlocked ? (
                    <>
                      <Text style={s.tileNum}>{lv.name}</Text>
                      <Stars count={stars} size={15} />
                      <Text style={s.tilePar}>{next ? 'PLAY' : `PAR ${lv.par}`}</Text>
                    </>
                  ) : (
                    <Text style={s.lock}>{'\u{1F512}'}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </Screen>
  );
};

const s = StyleSheet.create({
  flex: { flex: 1 },
  body: { flex: 1, flexDirection: 'row', gap: 14 },
  rail: { width: 230, flexGrow: 0 },
  railInner: { gap: 8, paddingBottom: 8 },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: ui.glassSoft,
    borderWidth: 1,
    borderColor: ui.lineSoft,
  },
  railActive: { backgroundColor: ui.glass, borderColor: ui.gold, borderWidth: 1.5 },
  locked: { opacity: 0.6, backgroundColor: 'rgba(14,10,38,0.85)' },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeActive: { backgroundColor: ui.gold },
  badgeText: { color: ui.cream, fontSize: 16, fontWeight: '900' },
  railName: { color: ui.cream, fontSize: 13, fontWeight: '900', letterSpacing: 0.5 },
  railStars: { color: ui.dim, fontSize: 11, fontWeight: '800', marginTop: 2 },
  main: { flex: 1, gap: 10 },
  chTitle: { color: ui.gold, fontSize: 16, fontWeight: '900', letterSpacing: 2 },
  grid: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignContent: 'flex-start' },
  tile: {
    width: '17.8%',
    aspectRatio: 1.15,
    backgroundColor: ui.glass,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ui.lineSoft,
    borderBottomWidth: 4,
    borderBottomColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tileDone: { borderColor: ui.line },
  tileNext: { borderColor: ui.pink, borderWidth: 2, backgroundColor: 'rgba(255,63,134,0.18)' },
  tileNum: { color: ui.cream, fontSize: 24, fontWeight: '900' },
  tilePar: { color: ui.dim, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  lock: { fontSize: 22 },
});
