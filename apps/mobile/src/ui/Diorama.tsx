import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView } from 'react-native-webview';
import { DIORAMA_HTML } from './dioramaHtml.js';

/** The floating-tiles + pink block hero from the approved Splash/Home designs (transparent, non-interactive). */
export const Diorama: React.FC<{ readonly style?: StyleProp<ViewStyle> }> = ({ style }) => (
  <View style={[s.box, style]} pointerEvents="none">
    <WebView
      originWhitelist={['*']}
      source={{ html: DIORAMA_HTML }}
      style={s.web}
      scrollEnabled={false}
      javaScriptEnabled
      androidLayerType="hardware"
      backgroundColor="transparent"
      containerStyle={s.web}
    />
  </View>
);

const s = StyleSheet.create({
  box: { overflow: 'hidden' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
