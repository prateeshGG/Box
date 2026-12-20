import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Screen, ui } from '../ui/kit.js';
import { BlockIcon } from '../ui/BlockIcon.js';
import { Diorama } from '../ui/Diorama.js';
import { playUi } from '../platform/uiSound.js';

const STAGES = [
  { pct: 22, label: 'Preparing the sky' },
  { pct: 54, label: 'Loading levels' },
  { pct: 84, label: 'Warming up the block' },
  { pct: 100, label: 'Ready' },
] as const;

const BRAND = { top: '#ff5a8e', left: '#ec2f6b', right: '#a81647', spec: '#ffb3cc' } as const;

export interface SplashScreenProps {
  /** True once saved progress has been read from storage. */
  readonly dataReady: boolean;
  /** True if the bundled levels or storage failed to load. */
  readonly failed: boolean;
  readonly version: string;
  readonly onStart: () => void;
  readonly onRetry: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ dataReady, failed, version, onStart, onRetry }) => {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const t1 = setTimeout(() => setStage((s) => Math.max(s, 1)), 650);
    return () => clearTimeout(t1);
  }, []);
  useEffect(() => {
    if (!dataReady || failed) return undefined;
    const t2 = setTimeout(() => setStage((s) => Math.max(s, 2)), 800);
    const t3 = setTimeout(() => setStage((s) => Math.max(s, 3)), 1500);
    return () => {
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [dataReady, failed]);

  const ready = stage === 3 && dataReady && !failed;
  const st = STAGES[stage]!;

  return (
    <Screen variant="home">
      <Pressable
        style={s.fill}
        onPress={
          ready
            ? () => {
                playUi('start_chime');
                onStart();
              }
            : undefined
        }
        testID="splash-root"
      >
        <View style={s.row}>
          <Diorama style={s.diorama} />
          <View style={s.hero}>
            <View style={s.brand}>
              <BlockIcon colors={BRAND} scale={0.62} />
              <View>
                <Text style={s.word}>TITLE</Text>
                <Text style={s.tag}>100 handcrafted rolling puzzles</Text>
              </View>
            </View>
            <View style={s.slot}>
              {failed ? (
                <View style={s.err} testID="splash-failed">
                  <View style={{ flex: 1, gap: 3 }}>
                    <Text style={s.errTitle}>Couldn't finish loading</Text>
                    <Text style={s.errDesc}>Something interrupted startup. Try again to continue.</Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      playUi('ui_tap_soft');
                      onRetry();
                    }}
                    style={s.retry}
                    testID="splash-retry"
                  >
                    <Text style={s.retryText}>Retry</Text>
                  </Pressable>
                </View>
              ) : ready ? (
                <View style={{ gap: 10 }} testID="splash-ready">
                  <Pressable
                    onPress={() => {
                      playUi('start_chime');
                      onStart();
                    }}
                    style={({ pressed }) => [s.startWrap, pressed && { opacity: 0.92, transform: [{ translateY: 1 }] }]}
                    testID="splash-start"
                  >
                    <LinearGradient
                      colors={['#ff4f87', '#ec2f6b', '#b3194c']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={s.start}
                    >
                      <Text style={s.startText}>Tap to start  {'\u203a'}</Text>
                    </LinearGradient>
                  </Pressable>
                  <Text style={s.hint}>Tap anywhere to unlock sound and begin</Text>
                </View>
              ) : (
                <View style={{ gap: 10 }} testID="splash-loading">
                  <View style={s.head}>
                    <Text style={s.status}>{st.label}</Text>
                    <Text style={s.pct}>{st.pct}%</Text>
                  </View>
                  <View style={s.track}>
                    <View style={[s.fillBar, { width: `${st.pct}%` }]} />
                  </View>
                  <View style={s.dots}>
                    {STAGES.map((_, i) => (
                      <View key={i} style={[s.dot, i < stage && s.dotDone, i === stage && s.dotCur]} />
                    ))}
                  </View>
                </View>
              )}
            </View>
          </View>
        </View>
        <Text style={s.version}>v{version}</Text>
      </Pressable>
    </Screen>
  );
};

const s = StyleSheet.create({
  fill: { flex: 1 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 24 },
  diorama: { flex: 1, height: '100%' },
  hero: { flex: 1.08, maxWidth: 400, gap: 22 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  word: { color: ui.cream, fontSize: 34, fontWeight: '700', letterSpacing: 8 },
  tag: { color: ui.dim, fontSize: 12, fontWeight: '500', letterSpacing: 0.5, marginTop: 4 },
  slot: { minHeight: 112, justifyContent: 'center' },
  head: { flexDirection: 'row', justifyContent: 'space-between' },
  status: { color: ui.cream, fontSize: 14, fontWeight: '600' },
  pct: { color: ui.dim, fontSize: 12.5, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.09)', overflow: 'hidden' },
  fillBar: { height: 6, borderRadius: 3, backgroundColor: '#ec2f6b' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { width: 18, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.14)' },
  dotDone: { backgroundColor: 'rgba(236,47,107,0.72)' },
  dotCur: { width: 28, backgroundColor: ui.pink },
  startWrap: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,178,204,0.52)',
    shadowColor: '#ec2f6b',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  start: {
    minHeight: 46,
    paddingHorizontal: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startText: { color: '#fff', fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },
  hint: { color: ui.muted, fontSize: 12, fontWeight: '500' },
  err: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 18,
    backgroundColor: 'rgba(44,18,28,0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,129,0.36)',
  },
  errTitle: { color: '#ffd6dd', fontSize: 13.5, fontWeight: '700' },
  errDesc: { color: ui.dim, fontSize: 12 },
  retry: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: { color: ui.cream, fontSize: 13, fontWeight: '700' },
  version: { position: 'absolute', right: 0, bottom: 0, color: ui.muted, fontSize: 11.5 },
});
