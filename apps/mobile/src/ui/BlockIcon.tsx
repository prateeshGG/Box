import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

export interface BlockColors {
  readonly top: string;
  readonly left: string;
  readonly right: string;
  readonly spec: string;
}

/** Isometric 1x1x2 block drawn with plain views (64x84 design units, scaled by `scale`). */
export const BlockIcon: React.FC<{ readonly colors: BlockColors; readonly scale?: number }> = ({ colors, scale = 1 }) => (
  <View style={{ width: 64 * scale, height: 84 * scale }}>
    <View style={{ position: 'absolute', left: 0, top: 0, width: 64, height: 84, transform: [{ scale }], transformOrigin: 'top left' }}>
      <View style={{ position: 'absolute', left: 12, top: 69, width: 40, height: 12, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.42)' }} />
      <LinearGradient
        colors={[colors.top, colors.left]}
        style={{ position: 'absolute', left: 12, top: 23.5, width: 20, height: 43, transform: [{ skewY: '30deg' }] }}
      />
      <LinearGradient
        colors={[colors.left, colors.right]}
        style={{ position: 'absolute', left: 32, top: 23.5, width: 20, height: 43, transform: [{ skewY: '-30deg' }] }}
      />
      <View
        style={{
          position: 'absolute',
          left: 32 - 14.15,
          top: 18 - 14.15,
          width: 28.3,
          height: 28.3,
          backgroundColor: colors.top,
          borderWidth: 1,
          borderColor: colors.spec,
          transform: [{ scaleY: 0.55 }, { rotate: '45deg' }],
        }}
      />
    </View>
  </View>
);
