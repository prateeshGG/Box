import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GlassButton, GoldButton, Panel, Pill, ProgressBar, Screen, ui } from '../ui/kit.js';
import { BlockIcon } from '../ui/BlockIcon.js';
import { Diorama } from '../ui/Diorama.js';
import { playUi } from '../platform/uiSound.js';
import type { PlayerProgressState } from '../storage/progressStore.js';
import type { PackIntegrityResult } from '../storage/packIntegrity.js';

const BRAND = { top: '#ff5a8e', left: '#ec2f6b', right: '#a81647', spec: '#ffb3cc' } as const;

export interface HomeScreenProps {
  readonly progress: PlayerProgressState;
  readonly totalStars: number;
  readonly integrity: PackIntegrityResult;
  readonly worldName?: string;
  readonly soundOn?: boolean;
  readonly onToggleSound?: (on: boolean) => void;
  readonly onPlay: () => void;
  readonly onOpenChapters: () => void;
  readonly onOpenSettings?: () => void;
  readonly onOpenShop?: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  progress,
  totalStars,
  integrity,
  worldName,
  soundOn = true,
  onToggleSound,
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
      <Diorama style={s.diorama} />

      <View style={s.top}>
        <View style={s.brand}>
          <BlockIcon colors={BRAND} scale={0.45} />
          <Text style={s.word}>TITLE</Text>
        </View>
        <View style={s.topRight}>
          <Pill glyph={'\u25CF'} value={String(progress.coins)} testID="coin-pill" />
          <Pill glyph={'\u2605'} value={`${totalStars}/300`} color={ui.star} />
          {onToggleSound ? (
            <Pressable
              onPress={() => { playUi(soundOn ? 'ui_tap' : 'sound_on'); onToggleSound(!soundOn); }}
              style={s.round}
              testID="home-sound-toggle"
              accessibilityLabel={soundOn ? 'Sound on' : 'Sound off'}
            >
              <Text style={[s.roundGlyph, !soundOn && { opacity: 0.4 }]}>{soundOn ? '\u266a' : '\u2715'}</Text>
            </Pressable>
          ) : null}
          {onOpenSettings ? (
            <Pressable onPress={() => { playUi('ui_tap'); onOpenSettings(); }} style={s.round} testID="home-settings-button">
              <Text style={s.roundGlyph}>{'\u2699'}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={s.spacer} />

      <View style={s.bottom}>
        <View style={s.card}>
          <Text style={s.cardKicker}>PROGRESS</Text>
          <Text style={s.cardBig}>{done} <Text style={s.cardSmall}>/ 100 cleared</Text></Text>
          <ProgressBar ratio={done / 100} />
        </View>
        <View style={s.actions}>
          <GoldButton
            label={resume ? 'Continue' : 'Play'}
            sub={`Level ${levelId}${worldName ? ` \u00b7 ${worldName}` : ''}`}
            glyph={'\u25B6'}
            onPress={onPlay}
            testID="home-play-button"
          />
          <View style={s.row}>
            <GlassButton label="Levels" onPress={onOpenChapters} testID="home-chapters-button" style={s.flex} />
            {onOpenShop ? <GlassButton label="Shop" onPress={onOpenShop} testID="home-shop-button" style={s.flex} /> : null}
          </View>
        </View>
      </View>
    </Screen>
  );
};

const s = StyleSheet.create({
  diorama: { position: 'absolute', left: '22%', right: '22%', top: '6%', bottom: '8%' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mark: { width: 32, height: 32, borderRadius: 9, backgroundColor: '#ec2f6b', borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)' },
  word: { color: ui.cream, fontSize: 22, fontWeight: '700', letterSpacing: 5 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.line, alignItems: 'center', justifyContent: 'center' },
  roundGlyph: { color: ui.dim, fontSize: 18, fontWeight: '700' },
  spacer: { flex: 1 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  card: { width: 200, gap: 6, padding: 14, borderRadius: 20, backgroundColor: ui.glass, borderWidth: 1, borderColor: ui.lineSoft },
  cardKicker: { color: ui.muted, fontSize: 10.5, fontWeight: '700', letterSpacing: 1 },
  cardBig: { color: ui.cream, fontSize: 24, fontWeight: '800' },
  cardSmall: { color: ui.dim, fontSize: 12, fontWeight: '500' },
  actions: { width: 270, gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  error: { margin: 24, gap: 8 },
  errorTitle: { color: ui.danger, fontSize: 20, fontWeight: '800' },
  errorBody: { color: ui.cream, fontSize: 14 },
  errorCode: { color: ui.dim, fontSize: 12 },
});
