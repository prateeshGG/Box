import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { CompiledLevel, MoveChar } from '@blockgame/core';
import type { HintResponse } from '../game/hintService.js';
import { crumb } from '../diagnostics.js';
import { BOARD_HTML } from './boardHtml.js';
import { BOARD_HTML_3D } from './board3dHtml.js';
import { buildBoardPayload, buildFramePayload } from './boardPayload.js';

export interface BoardViewProps {
  readonly compiledLevel: CompiledLevel;
  readonly state: number;
  readonly hintOverlay: HintResponse | null;
  readonly onSwipeMove: (move: MoveChar) => void;
  /** Change this value to make the next frame jump instead of animating. */
  readonly snapToken?: number;
  readonly swipeEnabled?: boolean;
}

interface WebViewHandle {
  injectJavaScript(script: string): void;
}

// Class-component ref typing in react-native-webview does not line up with React 19 types.
const WebView = RNWebView as unknown as React.ComponentType<WebViewProps & { ref?: React.Ref<WebViewHandle> }>;

const MOVES: readonly string[] = ['L', 'R', 'U', 'D'];

export const BoardView: React.FC<BoardViewProps> = ({
  compiledLevel,
  state,
  hintOverlay,
  onSwipeMove,
  snapToken = 0,
  swipeEnabled = true,
}) => {
  const web = useRef<WebViewHandle>(null);
  // Real 3D (WebGL) first; the flat canvas renderer is the safety net if WebGL fails on a device.
  const [use2d, setUse2d] = useState<boolean>(false);
  const ready = useRef(false);
  const latest = useRef({ compiledLevel, state, hintOverlay, snapToken, swipeEnabled });
  latest.current = { compiledLevel, state, hintOverlay, snapToken, swipeEnabled };
  const lastSnap = useRef(snapToken);
  const sentLevel = useRef<CompiledLevel | null>(null);

  const push = useCallback(() => {
    if (!ready.current) return;
    const cur = latest.current;
    const newLevel = sentLevel.current !== cur.compiledLevel;
    const snap = lastSnap.current !== cur.snapToken;
    lastSnap.current = cur.snapToken;
    let js = '';
    if (newLevel) {
      js += 'window.__bp.board(' + JSON.stringify(buildBoardPayload(cur.compiledLevel)) + ');';
      sentLevel.current = cur.compiledLevel;
    }
    js +=
      'window.__bp.frame(' +
      JSON.stringify(buildFramePayload(cur.compiledLevel, cur.state, cur.hintOverlay, newLevel || snap)) +
      ');true;';
    web.current?.injectJavaScript(js);
  }, []);

  useEffect(() => {
    push();
  }, [compiledLevel, state, hintOverlay, snapToken, push]);

  useEffect(() => {
    if (use2d) return undefined;
    const id = setTimeout(() => {
      if (!ready.current) {
        crumb('board: 3d did not start, falling back to 2d');
        setUse2d(true);
      }
    }, 10000);
    return () => clearTimeout(id);
  }, [use2d]);

  const onMessage = (e: WebViewMessageEvent): void => {
    try {
      const msg = JSON.parse(e.nativeEvent.data) as { t?: string; m?: string; msg?: string };
      if (msg.t === 'ready') {
        crumb('board: webview ready');
        ready.current = true;
        sentLevel.current = null;
        push();
      } else if (msg.t === 'swipe' && latest.current.swipeEnabled && typeof msg.m === 'string' && MOVES.includes(msg.m)) {
        onSwipeMove(msg.m as MoveChar);
      } else if (msg.t === 'error') {
        crumb('board: js error ' + String(msg.msg));
        if (String(msg.msg).startsWith('webgl') && !use2d) {
          ready.current = false;
          sentLevel.current = null;
          setUse2d(true);
        }
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View style={styles.container} testID="board-view">
      <WebView
        key={use2d ? 'board-2d' : 'board-3d'}
        ref={web}
        originWhitelist={['*']}
        source={{ html: use2d ? BOARD_HTML : BOARD_HTML_3D }}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        androidLayerType="hardware"
        style={styles.web}
        containerStyle={styles.web}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', backgroundColor: 'transparent' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
