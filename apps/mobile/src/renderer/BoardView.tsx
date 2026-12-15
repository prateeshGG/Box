import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import type { CompiledLevel, MoveChar } from '@blockgame/core';
import { colors } from '../../theme.js';
import type { HintResponse } from '../game/hintService.js';
import { mapIsoSwipeToMove } from '../game/input.js';
import { createGLCanvas } from './glCanvas.js';
import { crumb } from '../diagnostics.js';
import {
  buildBoardScene,
  fitCameraToAspect,
  updateBoardScene,
  type BoardSceneGraph,
} from './sceneBuilder.js';

export interface BoardViewProps {
  readonly compiledLevel: CompiledLevel;
  readonly state: number;
  readonly hintOverlay: HintResponse | null;
  readonly onSwipeMove: (move: MoveChar) => void;
}

export const BoardView: React.FC<BoardViewProps> = ({
  compiledLevel,
  state,
  hintOverlay,
  onSwipeMove,
}) => {
  const graphRef = useRef<BoardSceneGraph | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const glRef = useRef<ExpoWebGLRenderingContext | null>(null);
  const [glError, setGlError] = useState<string | null>(null);
  const touchStartRef = useRef<{ readonly x: number; readonly y: number } | null>(null);

  const renderFrame = (): void => {
    const renderer = rendererRef.current;
    const graph = graphRef.current;
    const gl = glRef.current;
    if (!renderer || !graph || !gl) return;
    try {
      renderer.render(graph.scene, graph.camera);
      gl.endFrameEXP();
    } catch (e) {
      setGlError(e instanceof Error ? e.message : String(e));
    }
  };

  useEffect(() => {
    crumb('board: building scene');
    graphRef.current = buildBoardScene(compiledLevel);
    crumb('board: scene built');
    updateBoardScene(graphRef.current, compiledLevel, state, hintOverlay);
    fitCameraToAspect(
      graphRef.current,
      (glRef.current?.drawingBufferWidth ?? 1) / (glRef.current?.drawingBufferHeight ?? 1),
    );
    renderFrame();
  }, [compiledLevel]);

  useEffect(() => {
    if (!graphRef.current) return;
    updateBoardScene(graphRef.current, compiledLevel, state, hintOverlay);
    renderFrame();
  }, [compiledLevel, state, hintOverlay]);

  const handleContextCreate = (gl: ExpoWebGLRenderingContext): void => {
    try {
      crumb('gl: context created');
      glRef.current = gl;
      const renderer = new THREE.WebGLRenderer({
        canvas: createGLCanvas(gl),
        context: gl,
        antialias: true,
      });
      renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
      renderer.setClearColor(new THREE.Color(colors.backgroundBottom), 1);
      rendererRef.current = renderer;
      crumb('gl: renderer ok');

      if (!graphRef.current) {
        graphRef.current = buildBoardScene(compiledLevel);
      }
      updateBoardScene(graphRef.current, compiledLevel, state, hintOverlay);
      fitCameraToAspect(graphRef.current, gl.drawingBufferWidth / gl.drawingBufferHeight);
      renderFrame();
      crumb('gl: first frame drawn');
    } catch (e) {
      crumb('gl: ERROR ' + (e instanceof Error ? e.message : String(e)));
      setGlError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleTouchStart = (event: GestureResponderEvent): void => {
    touchStartRef.current = {
      x: event.nativeEvent.pageX,
      y: event.nativeEvent.pageY,
    };
  };

  const handleTouchEnd = (event: GestureResponderEvent): void => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const dx = event.nativeEvent.pageX - start.x;
    const dy = event.nativeEvent.pageY - start.y;
    const move = mapIsoSwipeToMove(dx, dy);
    if (move) {
      onSwipeMove(move);
    }
  };

  return (
    <View
      style={styles.container}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      testID="board-view"
    >
      {glError !== null ? <Text style={styles.err}>Renderer error: {glError}</Text> : null}
      <GLView style={styles.glView} onContextCreate={handleContextCreate} />
    </View>
  );
};

const styles = StyleSheet.create({
  err: { position: 'absolute', zIndex: 2, top: 8, left: 8, right: 8, color: '#ffb4b4', fontSize: 12 },
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: colors.backgroundBottom,
  },
  glView: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
