import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Deep-space backdrop shared by every menu screen (matches the approved designs). Static: no animation cost. */
export const StarField: React.FC<{ readonly seed?: number; readonly count?: number }> = ({ seed = 4219, count = 90 }) => {
  const stars = useMemo(() => {
    const r = seeded(seed);
    return Array.from({ length: count }, () => ({
      x: r() * 100,
      y: r() * 100,
      d: 0.9 + r() * 2,
      o: 0.14 + r() * 0.5,
    }));
  }, [seed, count]);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={['#080b13', '#101627', '#151c32']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
      <Glow style={{ left: '-10%', top: '-25%' }} rgb="111,227,255" />
      <Glow style={{ right: '-12%', bottom: '-35%' }} rgb="236,47,107" />
      {stars.map((st, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: `${st.x}%`,
            top: `${st.y}%`,
            width: st.d,
            height: st.d,
            borderRadius: st.d,
            backgroundColor: `rgba(220,232,255,${st.o.toFixed(2)})`,
          }}
        />
      ))}
    </View>
  );
};

/** Soft radial glow from stacked translucent ellipses (no radial-gradient primitive in React Native). */
const Glow: React.FC<{ readonly style: object; readonly rgb: string }> = ({ style, rgb }) => (
  <View style={[{ position: 'absolute', width: '62%', height: '100%', alignItems: 'center', justifyContent: 'center' }, style]}>
    {[1, 0.82, 0.64, 0.46, 0.3].map((k) => (
      <View
        key={k}
        style={{ position: 'absolute', width: `${k * 100}%`, height: `${k * 100}%`, borderRadius: 9999, backgroundColor: `rgba(${rgb},0.016)` }}
      />
    ))}
  </View>
);
