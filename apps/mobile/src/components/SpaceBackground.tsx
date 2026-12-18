import React from 'react';
import { ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

// Photo-real nebula background generated with ElevenLabs (assets/bg/space.jpg).
const SPACE = require('../../assets/bg/space.jpg') as number;

export interface SpaceBackgroundProps {
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: React.ReactNode;
}

export const SpaceBackground: React.FC<SpaceBackgroundProps> = ({ style, children }) => (
  <ImageBackground source={SPACE} resizeMode="cover" style={style}>
    <View style={styles.shade} pointerEvents="none" />
    {children}
  </ImageBackground>
);

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(8,4,24,0.28)' },
});
