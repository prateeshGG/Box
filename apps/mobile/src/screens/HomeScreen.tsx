import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GlassButton, GoldButton, Panel, Pill, ProgressBar, Screen, ui } from '../ui/kit.js';
import type { PlayerProgressState } from '../storage/progressStore.js';
import type { PackIntegrityResult } from '../storage/packIntegrity.js';

export interface HomeScreenProps {
  readonly progress: PlayerProgressState;
  readonly totalStars: number;
  readonly integrity: PackIntegrityResult;
  readonly onPlay: () => void;
  readonly onOpenChapters: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenShop?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  progress,
  totalStars,
  integrity,
  onPlay,
  onOpenChapters,
  onOpenSettings,
  onOpenShop,
}) => {
  if (!integrity.ok) {
    return (
      <Screen variant="home">
        <Panel style={s.error}>
          <View testID="pack-integrity-error">
            <Text style={s.errorTitle}>{integrity.title}</Text>
            <Text style={s.errorBody}>{integrity.message}</Text>
            <Text style={s.errorCode}>{integrity.errorCode}</Text>
          </View>
        </Panel>
      </Screen>
    );
  }

  const done = Object.values(progress.levelProgress).filter((p) => p.stars > 0).length;
  const resume = progress.resumeState;
  const levelId = resume ? resume.levelId : progress.unlockedLevelId;

  return (
    <Screen variant="home">
      <View style={s.top}>
        <Pill glyph={'\u25CF'} value={String(progress.coins)} testID="coin-pill" />
        <Pill glyph={'\u2605'} value={`${totalStars}/300`} />
      </View>

      <View style={s.body}>
        <View style={s.left}>
          <Text style={s.brand}>ROLLING BLOCK</Text>
          <Text style={s.tag}>Tip it. Roll it. Reach the glowing tile.</Text>

          <View style={s.progress}>
            <ProgressBar ratio={done / 100} />
            <Text style={s.progressText}>{done} / 100 LEVELS CLEARED</Text>
          </View>

          <GoldButton
            label={resume ? 'CONTINUE' : 'PLAY'}
            sub={`LEVEL ${levelId}`}
            glyph={'\u25B6'}
            onPress={onPlay}
            testID="home-play-button"
          />

          <View style={s.row}>
            <GlassButton label="LEVELS" glyph={'\u25A6'} onPress={onOpenChapters} testID="home-chapters-button" style={s.flex} />
            {onOpenSettings ? (
              <GlassButton label="SETTINGS" glyph={'\u2699'} onPress={onOpenSettings} testID="home-settings-button" style={s.flex} />
            ) : null}
            {onOpenShop ? (
              <GlassButton label="SHOP" glyph={'\u2726'} onPress={onOpenShop} testID="home-shop-button" style={s.flex} />
            ) : null}
          </View>
        </View>
      </View>
    </Screen>
  );
};

const s = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  body: { flex: 1, justifyContent: 'center' },
  left: { width: 360, gap: 14 },
  brand: {
    color: '#FFE3A3',
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: 3,
    textShadowColor: 'rgba(255,159,67,0.75)',
    textShadowRadius: 16,
  },
  tag: { color: ui.cream, fontSize: 14, fontWeight: '600', marginTop: -8, opacity: 0.9 },
  progress: { gap: 6 },
  progressText: { color: ui.dim, fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  error: { margin: 24, gap: 8 },
  errorTitle: { color: ui.danger, fontSize: 20, fontWeight: '900' },
  errorBody: { color: ui.cream, fontSize: 14 },
  errorCode: { color: ui.dim, fontSize: 12 },
});
