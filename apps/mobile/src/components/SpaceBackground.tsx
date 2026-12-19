import React from 'react';
import { ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

// Photo-real nebula background generated with ElevenLabs (assets/bg/space.jpg).
const IMAGES = {
  play: require('../../assets/bg/space.jpg') as number,
  home: require('../../assets/bg/home.jpg') as number,
  map: require('../../assets/bg/map.jpg') as number,
} as const;

export interface SpaceBackgroundProps {
  readonly variant?: keyof typeof IMAGES;
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: React.ReactNode;
}

export const SpaceBackground: React.FC<SpaceBackgroundProps> = ({ variant = 'play', style, children }) => (
  <ImageBackground source={IMAGES[variant]} resizeMode="cover" style={style}>
    <View style={styles.shade} pointerEvents="none" />
    {children}
  </ImageBackground>
);

const styles = StyleSheet.create({
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(6,3,20,0.18)' },
});
