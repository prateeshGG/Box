import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Panel, Pill, ProgressBar, Screen, ui } from '../ui/kit.js';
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
  const worldNum = Math.ceil(levelId / 10);

  return (
    <Screen variant="home">
      <Diorama style={s.diorama} />

      <View style={s.top}>
        <View style={s.brand}>
          <BlockIcon colors={BRAND} scale={0.44} />
          <Text style={s.word}>TITLE</Text>
        </View>
        <View style={s.topRight}>
          <Pressable
            onPress={() => {
              if (onOpenShop) {
                playUi('ui_tap');
                onOpenShop();
              }
            }}
          >
            <Pill glyph={'\u25CF'} value={String(progress.coins)} testID="coin-pill" />
          </Pressable>
          <Pressable
            onPress={() => {
              playUi('ui_tap');
              onOpenChapters();
            }}
          >
            <Pill glyph={'\u2605'} value={String(totalStars)} suffix=" / 300" color={ui.star} />
          </Pressable>
          {onToggleSound ? (
            <Pressable
              onPress={() => {
                playUi(soundOn ? 'ui_tap' : 'sound_on');
                onToggleSound(!soundOn);
              }}
              style={s.round}
              testID="home-sound-toggle"
              accessibilityLabel={soundOn ? 'Sound on' : 'Sound off'}
            >
              <Text style={[s.roundGlyph, !soundOn && { opacity: 0.4 }]}>{soundOn ? '\u266a' : '\u2715'}</Text>
            </Pressable>
          ) : null}
          {onOpenSettings ? (
            <Pressable
              onPress={() => {
                playUi('ui_tap');
                onOpenSettings();
              }}
              style={s.round}
              testID="home-settings-button"
            >
              <Text style={s.roundGlyph}>{'\u2699'}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={s.spacer} />

      <View style={s.bottom}>
        {/* Bottom-Left: Compact horizontal Progress Card (matches home_screen.html) */}
        <Pressable
          onPress={() => {
            playUi('ui_tap');
            onOpenChapters();
          }}
          style={({ pressed }) => [s.progressCard, pressed && { opacity: 0.9 }]}
        >
          <View style={s.progressHead}>
            <Text style={s.progressLabel}>PROGRESS</Text>
            <Text style={s.progressVal}>
              {done} <Text style={s.progressSub}>/ 100 cleared</Text>
            </Text>
          </View>
          <ProgressBar ratio={done / 100} height={5} />
        </Pressable>

        {/* Bottom-Right: Continue / Play Primary Card + Levels & Shop row */}
        <View style={s.actions}>
          <Pressable
            onPress={() => {
              playUi('play_chord');
              onPlay();
            }}
            testID="home-play-button"
            style={({ pressed }) => [s.playWrap, pressed && { opacity: 0.92, transform: [{ translateY: 1 }] }]}
          >
            <LinearGradient
              colors={['#ff4f87', '#ec2f6b', '#b3194c']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={s.playBtn}
            >
              <View style={s.playCopy}>
                <Text style={s.playTitle}>{resume ? 'Continue' : 'Play'}</Text>
                <Text style={s.playSub} numberOfLines={1}>
                  Level {levelId} {'\u00b7'} {worldName ? `World ${worldNum}` : `World ${worldNum}`}
                </Text>
              </View>
              <View style={s.playBadge}>
                <Text style={s.playArrow}>{'\u25B6'}</Text>
              </View>
            </LinearGradient>
          </Pressable>

          <View style={s.row}>
            <Pressable
              onPress={() => {
                playUi('ui_tap');
                onOpenChapters();
              }}
              testID="home-chapters-button"
              style={({ pressed }) => [s.secBtn, pressed && { opacity: 0.88 }]}
            >
              <Text style={s.secGlyph}>{'\u229E'}</Text>
              <Text style={s.secText}>Levels</Text>
            </Pressable>
            {onOpenShop ? (
              <Pressable
                onPress={() => {
                  playUi('ui_tap');
                  onOpenShop();
                }}
                testID="home-shop-button"
                style={({ pressed }) => [s.secBtn, pressed && { opacity: 0.88 }]}
              >
                <Text style={s.secGlyph}>{'\u25C8'}</Text>
                <Text style={s.secText}>Shop</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Screen>
  );
};

const s = StyleSheet.create({
  diorama: { position: 'absolute', left: '16%', right: '20%', top: '4%', bottom: '8%' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { color: ui.cream, fontSize: 20, fontWeight: '700', letterSpacing: 5 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundGlyph: { color: ui.dim, fontSize: 16, fontWeight: '700' },
  spacer: { flex: 1 },
  bottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 },
  progressCard: {
    width: 248,
    gap: 8,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(16, 21, 35, 0.66)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.11)',
  },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  progressLabel: { color: ui.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  progressVal: { color: ui.cream, fontSize: 13.5, fontWeight: '700' },
  progressSub: { color: ui.dim, fontSize: 11.5, fontWeight: '500' },
  actions: { width: 266, gap: 9 },
  playWrap: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 178, 204, 0.45)',
    shadowColor: '#ec2f6b',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 10,
  },
  playBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 18,
    minHeight: 62,
  },
  playCopy: { flex: 1, gap: 2 },
  playTitle: { color: '#ffffff', fontSize: 18, fontWeight: '800', letterSpacing: -0.2 },
  playSub: { color: 'rgba(255, 255, 255, 0.84)', fontSize: 12, fontWeight: '600' },
  playBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playArrow: { color: '#ffffff', fontSize: 14, marginLeft: 2 },
  row: { flexDirection: 'row', gap: 9 },
  secBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(16, 21, 35, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  secGlyph: { color: ui.dim, fontSize: 13 },
  secText: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  error: { margin: 24, gap: 8 },
  errorTitle: { color: ui.danger, fontSize: 20, fontWeight: '800' },
  errorBody: { color: ui.cream, fontSize: 14 },
  errorCode: { color: ui.dim, fontSize: 12 },
});
