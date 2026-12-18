import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { asyncStorage } from './storage/asyncStorageAdapter.js';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../theme.js';
import { loadBundledPack } from './levelPack.js';
import { verifyLevelPackIntegrity } from './storage/packIntegrity.js';
import { createDefaultProgressState, ProgressStore, type PlayerProgressState } from './storage/progressStore.js';
import { INITIAL_STACK, currentRoute, navReducer } from './navigation.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { ChapterMapScreen } from './screens/ChapterMapScreen.js';
import { LevelSelectScreen } from './screens/LevelSelectScreen.js';
import { LevelPreviewSheet } from './screens/LevelPreviewSheet.js';
import { GameplayScreen } from './screens/GameplayScreen.js';
import { SettingsScreen } from './screens/SettingsScreen.js';
import type { ResumePayload } from './game/gameController.js';
import type { LevelData } from './types/level.js';
import { crumb, installGlobalErrorTrail, takePreviousTrail } from './diagnostics.js';
import { PROGRESS_STORAGE_KEY } from './storage/progressStore.js';
import { createExpoAudioPlayer } from './platform/audioPlayer.js';
import { setAudioPlayer } from './platform/feedback.js';

const SOUND_KEY = 'blockgame.sound.v1';

export const App: React.FC = () => {
  const pack = useMemo(() => loadBundledPack(), []);
  const integrity = useMemo(() => verifyLevelPackIntegrity(pack), [pack]);
  const store = useRef(new ProgressStore(asyncStorage)).current;
  const [progress, setProgress] = useState<PlayerProgressState>(createDefaultProgressState());
  const [ready, setReady] = useState(false);
  const [stack, dispatch] = useReducer(navReducer, INITIAL_STACK);
  const [preview, setPreview] = useState<LevelData | null>(null);
  const [analytics, setAnalytics] = useState(false);
  const sound = useRef(createExpoAudioPlayer()).current;
  const [soundOn, setSoundOn] = useState(true);
  useEffect(() => {
    setAudioPlayer(sound);
    Promise.resolve(asyncStorage.getItem(SOUND_KEY))
      .then((v) => {
        const on = v !== 'off';
        sound.setEnabled(on);
        setSoundOn(on);
      })
      .catch(() => undefined);
  }, [sound]);
  const toggleSound = (on: boolean): void => {
    sound.setEnabled(on);
    setSoundOn(on);
    Promise.resolve(asyncStorage.setItem(SOUND_KEY, on ? 'on' : 'off')).catch(() => undefined);
    if (on) sound.play('tap');
  };

  const [prevTrail, setPrevTrail] = useState<string[]>([]);
  useEffect(() => {
    installGlobalErrorTrail();
    takePreviousTrail().then(setPrevTrail).catch(() => undefined).finally(() => crumb('app: started'));
  }, []);

  useEffect(() => {
    store
      .hydrate()
      .then(setProgress)
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, [store]);

  const levelById = (id: number): LevelData | undefined => pack.levels.find((l) => l.id === id);
  const route = currentRoute(stack);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.backgroundBottom }} />;
  }

  let body: React.ReactElement;
  switch (route.name) {
    case 'home':
      body = (
        <HomeScreen
          progress={progress}
          totalStars={store.getTotalStars()}
          integrity={integrity}
          onPlay={() => {
            crumb('home: Play pressed');
            dispatch({ type: 'push', route: { name: 'play', levelId: Math.min(progress.unlockedLevelId, pack.levels.length) } });
          }}
          onOpenChapters={() => dispatch({ type: 'push', route: { name: 'chapters' } })}
        />
      );
      break;
    case 'chapters':
      body = (
        <ChapterMapScreen
          levels={pack.levels}
          progress={progress}
          onSelectChapter={(chapter) => dispatch({ type: 'push', route: { name: 'levels', chapter } })}
          onBack={() => dispatch({ type: 'pop' })}
        />
      );
      break;
    case 'levels':
      body = (
        <LevelSelectScreen
          chapter={route.chapter}
          levels={pack.levels}
          progress={progress}
          onSelectLevel={(lv) => setPreview(lv)}
          onBack={() => dispatch({ type: 'pop' })}
        />
      );
      break;
    case 'play': {
      const lv = levelById(route.levelId);
      body = lv ? (
        <GameplayScreen
          key={lv.id}
          level={lv}
          initialResume={progress.resumeState}
          onLevelComplete={(id, moves, stars) => {
            store.recordLevelCompletion(id, moves, stars).then(setProgress).catch(() => undefined);
          }}
          onSaveResume={(payload: ResumePayload | null) => {
            (payload ? store.saveResumeState(payload) : store.clearResumeState())
              .then(setProgress)
              .catch(() => undefined);
          }}
          onNextLevel={
            lv.id < pack.levels.length
              ? () => dispatch({ type: 'replace', route: { name: 'play', levelId: lv.id + 1 } })
              : undefined
          }
          onExit={() => dispatch({ type: 'pop' })}
        />
      ) : (
        <Text>Level not found</Text>
      );
      break;
    }
    case 'settings':
      body = (
        <SettingsScreen
          soundEnabled={soundOn}
          onToggleSound={toggleSound}
          analyticsConsent={analytics}
          isGuest
          onToggleAnalytics={setAnalytics}
          onRestorePurchases={() => Alert.alert('Purchases', 'Store purchases are not configured in this build.')}
          onLinkAccount={() => Alert.alert('Account', 'Account linking is not configured in this build.')}
          onConfirmDeleteAccount={() => {
            Promise.resolve(asyncStorage.removeItem(PROGRESS_STORAGE_KEY))
              .then(() => store.hydrate())
              .then(setProgress)
              .catch(() => undefined);
            dispatch({ type: 'reset' });
          }}
          onBack={() => dispatch({ type: 'pop' })}
        />
      );
      break;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {body}
      {prevTrail.length > 0 ? (
        <Text
          onPress={() => setPrevTrail([])}
          style={{ position: 'absolute', top: 40, left: 8, right: 8, backgroundColor: '#000c', color: '#9fe', fontSize: 11, padding: 6 }}
        >
          Last run ended after (tap to hide):{'\n'}
          {prevTrail.slice(-8).join('\n')}
        </Text>
      ) : null}
      <LevelPreviewSheet
        visible={preview !== null}
        level={preview}
        progressEntry={preview ? progress.levelProgress[String(preview.id)] : undefined}
        onPlay={(lv) => {
          setPreview(null);
          dispatch({ type: 'push', route: { name: 'play', levelId: lv.id } });
        }}
        onClose={() => setPreview(null)}
      />
    </SafeAreaProvider>
  );
};
