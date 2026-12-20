import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import type { CompiledLevel, MoveChar } from '@blockgame/core';
import type { HintResponse } from '../game/hintService.js';
import { isMotionDoneMessage, type MotionDoneMessage } from '../game/motionSequence.js';
import type { FinishId } from '../storage/shopStore.js';
import { crumb } from '../diagnostics.js';
import { BOARD_HTML } from './boardHtml.js';
import { buildBoardPayload, buildFramePayload, type MoveEventPayload } from './boardPayload.js';

export interface BoardViewProps {
  readonly compiledLevel: CompiledLevel;
  readonly state: number;
  readonly hintOverlay: HintResponse | null;
  readonly onSwipeMove: (move: MoveChar) => void;
  /** Change this value to make the next frame jump instead of animating. */
  readonly snapToken?: number;
  readonly swipeEnabled?: boolean;
  /** Optional equipped shop finish (defaults to Gloss Rose). */
  readonly finishId?: FinishId;
  /** Optional core move outcome so the renderer animates rolls, falls, glass shatters, splits, and merges from packages/core. */
  readonly lastMove?: MoveEventPayload | null;
  /** Optional callback invoked when the WebView finishes animating a move sequence. */
  readonly onMotionDone?: (msg: MotionDoneMessage) => void;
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
  finishId = 'rose',
  lastMove = null,
  onMotionDone,
}) => {
  const web = useRef<WebViewHandle>(null);
  const ready = useRef(false);
  const latest = useRef({ compiledLevel, state, hintOverlay, snapToken, swipeEnabled, finishId, lastMove, onMotionDone });
  latest.current = { compiledLevel, state, hintOverlay, snapToken, swipeEnabled, finishId, lastMove, onMotionDone };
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
      JSON.stringify(
        buildFramePayload(
          cur.compiledLevel,
          cur.state,
          cur.hintOverlay,
          newLevel || snap,
          cur.finishId,
          newLevel || snap ? null : cur.lastMove,
        ),
      ) +
      ');true;';
    web.current?.injectJavaScript(js);
  }, []);

  useEffect(() => {
    push();
  }, [compiledLevel, state, hintOverlay, snapToken, finishId, lastMove, push]);

  const onMessage = (e: WebViewMessageEvent): void => {
    try {
      const raw: unknown = JSON.parse(e.nativeEvent.data);
      if (isMotionDoneMessage(raw)) {
        latest.current.onMotionDone?.(raw);
        return;
      }
      const msg = raw as { t?: string; m?: string; msg?: string };
      if (msg.t === 'ready') {
        crumb('board: webview ready');
        ready.current = true;
        sentLevel.current = null;
        push();
      } else if (msg.t === 'swipe' && latest.current.swipeEnabled && typeof msg.m === 'string' && MOVES.includes(msg.m)) {
        onSwipeMove(msg.m as MoveChar);
      } else if (msg.t === 'error') {
        crumb('board: js error ' + String(msg.msg));
      }
    } catch {
      // ignore malformed messages
    }
  };

  return (
    <View style={styles.container} testID="board-view">
      <WebView
        ref={web}
        originWhitelist={['*']}
        source={{ html: BOARD_HTML }}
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
