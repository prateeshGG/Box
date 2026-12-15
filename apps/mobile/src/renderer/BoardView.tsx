import React, { useEffect, useRef } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import * as THREE from 'three';
import type { CompiledLevel, MoveChar } from '@blockgame/core';
import { colors } from '../../theme.js';
import type { HintResponse } from '../game/hintService.js';
import { mapIsoSwipeToMove } from '../game/input.js';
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
  const touchStartRef = useRef<{ readonly x: number; readonly y: number } | null>(null);

  const renderFrame = (): void => {
    const renderer = rendererRef.current;
    const graph = graphRef.current;
    const gl = glRef.current;
    if (!renderer || !graph || !gl) return;
    renderer.render(graph.scene, graph.camera);
    gl.endFrameEXP();
  };

  useEffect(() => {
    graphRef.current = buildBoardScene(compiledLevel);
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
    glRef.current = gl;
    const renderer = new THREE.WebGLRenderer({
      context: gl,
      antialias: true,
    });
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight);
    renderer.setClearColor(new THREE.Color(colors.backgroundBottom), 1);
    rendererRef.current = renderer;

    if (!graphRef.current) {
      graphRef.current = buildBoardScene(compiledLevel);
    }
    updateBoardScene(graphRef.current, compiledLevel, state, hintOverlay);
    fitCameraToAspect(graphRef.current, gl.drawingBufferWidth / gl.drawingBufferHeight);
    renderFrame();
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
      <GLView style={styles.glView} onContextCreate={handleContextCreate} msaaSamples={4} />
    </View>
  );
};

const styles = StyleSheet.create({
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
