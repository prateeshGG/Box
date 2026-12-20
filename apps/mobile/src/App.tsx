import React, { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { Alert, Linking, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { asyncStorage } from './storage/asyncStorageAdapter.js';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { loadBundledPack } from './levelPack.js';
import { verifyLevelPackIntegrity } from './storage/packIntegrity.js';
import { createDefaultProgressState, ProgressStore, type PlayerProgressState } from './storage/progressStore.js';
import { INITIAL_STACK, currentRoute, navReducer } from './navigation.js';
import { HomeScreen } from './screens/HomeScreen.js';
import { ChapterMapScreen } from './screens/ChapterMapScreen.js';
import { GameplayScreen } from './screens/GameplayScreen.js';
import { SettingsScreen } from './screens/SettingsScreen.js';
import type { ResumePayload } from './game/gameController.js';
import type { LevelData } from './types/level.js';
import { crumb, installGlobalErrorTrail, takePreviousTrail } from './diagnostics.js';
import { PROGRESS_STORAGE_KEY } from './storage/progressStore.js';
import { DEFAULT_PREFS, loadPrefs, savePrefs, type Prefs } from './storage/prefs.js';
import { setHapticsEnabled } from './platform/feedback.js';
import { SplashScreen } from './screens/SplashScreen.js';
import { ShopScreen } from './screens/ShopScreen.js';
import { ShopStore, FINISHES, type FinishId, type ShopState } from './storage/shopStore.js';
import { createExpoAudioPlayer } from './platform/audioPlayer.js';
import { setAudioPlayer } from './platform/feedback.js';

const SOUND_KEY = 'blockgame.sound.v1';

const appVersion = '1.0.0';

function openLegal(kind: 'privacy' | 'terms'): void {
  const url = kind === 'privacy' ? process.env['EXPO_PUBLIC_PRIVACY_URL'] : process.env['EXPO_PUBLIC_TERMS_URL'];
  if (url && /^https:\/\//.test(url)) {
    Linking.openURL(url).catch(() => undefined);
  } else {
    Alert.alert(kind === 'privacy' ? 'Privacy policy' : 'Terms of use', 'This link is not configured in this build.');
  }
}

export const App: React.FC = () => {
  const pack = useMemo(() => loadBundledPack(), []);
  const integrity = useMemo(() => verifyLevelPackIntegrity(pack), [pack]);
  const store = useRef(new ProgressStore(asyncStorage)).current;
  const [progress, setProgress] = useState<PlayerProgressState>(createDefaultProgressState());
  const [ready, setReady] = useState(false);
  const [started, setStarted] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const shopStore = useRef(new ShopStore(asyncStorage)).current;
  const [shop, setShop] = useState<ShopState>(shopStore.get());
  const [stack, dispatch] = useReducer(navReducer, INITIAL_STACK);
  const [analytics, setAnalytics] = useState(false);
  const sound = useRef(createExpoAudioPlayer()).current;
  const [soundOn, setSoundOn] = useState(true);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);
  useEffect(() => {
    loadPrefs(asyncStorage)
      .then((p) => {
        setPrefs(p);
        setHapticsEnabled(p.haptics);
      })
      .catch(() => undefined);
  }, []);
  const togglePref = (key: keyof Prefs, value: boolean): void => {
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    if (key === 'haptics') setHapticsEnabled(value);
    savePrefs(asyncStorage, next).catch(() => undefined);
  };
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

  const boot = (): void => {
    setLoadFailed(false);
    Promise.all([store.hydrate(), shopStore.hydrate()])
      .then(([pr, sh]) => {
        setProgress(pr);
        setShop(sh);
        setReady(true);
      })
      .catch(() => setLoadFailed(true));
  };
  useEffect(boot, [store]);

  const levelById = (id: number): LevelData | undefined => pack.levels.find((l) => l.id === id);
  const route = currentRoute(stack);

  if (!started) {
    return (
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SplashScreen
          dataReady={ready}
          failed={loadFailed || !integrity.ok}
          version={appVersion}
          onStart={() => setStarted(true)}
          onRetry={boot}
        />
      </SafeAreaProvider>
    );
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
          onOpenSettings={() => dispatch({ type: 'push', route: { name: 'settings' } })}
          onOpenShop={() => dispatch({ type: 'push', route: { name: 'shop' } })}
          soundOn={soundOn}
          onToggleSound={toggleSound}
          worldName={pack.levels.find((l) => l.id === (progress.resumeState ? progress.resumeState.levelId : progress.unlockedLevelId))?.chapterName}
        />
      );
      break;
    case 'chapters':
    case 'levels':
      body = (
        <ChapterMapScreen
          levels={pack.levels}
          progress={progress}
          initialChapter={route.name === 'levels' ? route.chapter : undefined}
          onPlayLevel={(lv) => dispatch({ type: 'push', route: { name: 'play', levelId: lv.id } })}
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
          finishId={FINISHES.some((f) => f.id === progress.equippedCosmetics.blockSkin) ? (progress.equippedCosmetics.blockSkin as FinishId) : 'rose'}
          coins={progress.coins}
          previousBestMoves={progress.levelProgress[String(lv.id)]?.bestMoves ?? null}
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
    case 'shop': {
      const eq = FINISHES.some((f) => f.id === progress.equippedCosmetics.blockSkin) ? progress.equippedCosmetics.blockSkin : 'rose';
      body = (
        <ShopScreen
          coins={progress.coins}
          owned={shop.owned}
          equipped={eq}
          adsRemoved={shop.adsRemoved}
          onBack={() => dispatch({ type: 'pop' })}
          onBuyFinish={async (id: FinishId) => {
            const f = FINISHES.find((x) => x.id === id);
            if (!f) return false;
            const after = await store.spendCoins(f.price);
            if (!after) return false;
            setShop(await shopStore.addFinish(id));
            setProgress(await store.equipCosmetic({ blockSkin: id }));
            return true;
          }}
          onEquip={(id: FinishId) => {
            store.equipCosmetic({ blockSkin: id }).then(setProgress).catch(() => undefined);
          }}
          onBuyPack={() => Promise.resolve('Store purchases are not configured in this build.')}
          onRemoveAds={() => Promise.resolve('Store purchases are not configured in this build.')}
          onRestore={() => Promise.resolve('Store purchases are not configured in this build.')}
        />
      );
      break;
    }
    case 'settings':
      body = (
        <SettingsScreen
          soundEnabled={soundOn}
          onToggleSound={toggleSound}
          prefs={prefs}
          version={appVersion}
          onTogglePref={togglePref}
          onOpenPrivacy={() => openLegal('privacy')}
          onOpenTerms={() => openLegal('terms')}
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
    </SafeAreaProvider>
  );
};
