import * as THREE from 'three';
import {
  describe,
  initState,
  type CompiledLevel,
  type MoveChar,
  type StateDescription,
} from '@blockgame/core';
import { colors, materials3D } from '../../theme.js';
import type { HintResponse } from '../game/hintService.js';

export const TILE_SIZE = 1;
export const TILE_HEIGHT = 0.24;
export const BLOCK_WIDTH = 0.92;
export const BLOCK_HEIGHT = 1.92;
export const CUBE_SIZE = 0.92;
const DEAD_END_TINT_HEX = '#64748B';

export interface BridgeVisual {
  readonly bridgeId: number;
  readonly openGroup: THREE.Group;
  readonly closedGroup: THREE.Group;
}

export interface CubeVisual {
  readonly group: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly glowRing: THREE.Mesh;
  readonly chevron: THREE.Mesh;
}

export interface BoardSceneGraph {
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly boardGroup: THREE.Group;
  readonly tilesGroup: THREE.Group;
  readonly normalTiles: THREE.Mesh[];
  readonly fragileTiles: THREE.Group[];
  readonly bridges: BridgeVisual[];
  readonly softSwitches: THREE.Group[];
  readonly heavySwitches: THREE.Group[];
  readonly splitters: THREE.Group[];
  readonly goalGroup: THREE.Group;
  readonly blockMesh: THREE.Mesh;
  readonly cubes: readonly [CubeVisual, CubeVisual];
  readonly hintOverlayGroup: THREE.Group;
  readonly width: number;
  readonly height: number;
  isDesaturated: boolean;
}

export type AnimationKind = 'roll' | 'cube_step' | 'fall' | 'idle';

export interface RollAnimationInput {
  readonly kind: AnimationKind;
  readonly from: StateDescription;
  readonly to: StateDescription;
  readonly move: MoveChar;
  readonly progress: number; // clamped 0..1
}

export interface RollAnimationPose {
  readonly kind: AnimationKind;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: readonly [number, number, number];
  readonly opacity: number;
}

function boardToWorldX(x: number, width: number): number {
  return (x - (width - 1) / 2) * TILE_SIZE;
}

function boardToWorldZ(y: number, height: number): number {
  return (y - (height - 1) / 2) * TILE_SIZE;
}

function createNormalTileMesh(x: number, y: number, w: number, h: number): THREE.Mesh {
  const geom = new THREE.BoxGeometry(TILE_SIZE * 0.96, TILE_HEIGHT, TILE_SIZE * 0.96);
  const topMat = new THREE.MeshStandardMaterial({
    color: materials3D.normalTile.top.color,
    roughness: materials3D.normalTile.top.roughness,
    metalness: materials3D.normalTile.top.metalness,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    color: materials3D.normalTile.side.color,
    roughness: materials3D.normalTile.side.roughness,
    metalness: materials3D.normalTile.side.metalness,
  });
  // BoxGeometry face order: +x, -x, +y (top), -y (bottom), +z, -z
  const mesh = new THREE.Mesh(geom, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  mesh.name = `tile-normal-${x}-${y}`;
  mesh.position.set(boardToWorldX(x, w), -TILE_HEIGHT / 2, boardToWorldZ(y, h));
  return mesh;
}

function createFragileTileGroup(x: number, y: number, w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `tile-fragile-${x}-${y}`;
  group.position.set(boardToWorldX(x, w), 0, boardToWorldZ(y, h));

  const geom = new THREE.BoxGeometry(TILE_SIZE * 0.94, TILE_HEIGHT * 0.92, TILE_SIZE * 0.94);
  const mat = new THREE.MeshStandardMaterial({
    color: materials3D.fragileTile.color,
    roughness: materials3D.fragileTile.roughness,
    metalness: materials3D.fragileTile.metalness,
  });
  const tileMesh = new THREE.Mesh(geom, mat);
  tileMesh.name = `tile-fragile-body-${x}-${y}`;
  tileMesh.position.y = -TILE_HEIGHT / 2;
  group.add(tileMesh);

  // Decorative crack lines across the top of the fragile tile
  const crackPoints = [
    new THREE.Vector3(-0.34, 0.006, -0.26),
    new THREE.Vector3(-0.04, 0.006, -0.02),
    new THREE.Vector3(-0.04, 0.006, -0.02),
    new THREE.Vector3(0.3, 0.006, 0.24),
    new THREE.Vector3(-0.04, 0.006, -0.02),
    new THREE.Vector3(0.22, 0.006, -0.28),
  ];
  const crackGeom = new THREE.BufferGeometry().setFromPoints(crackPoints);
  const crackMat = new THREE.LineBasicMaterial({ color: colors.textOnPrimary });
  const cracks = new THREE.LineSegments(crackGeom, crackMat);
  cracks.name = `tile-fragile-cracks-${x}-${y}`;
  group.add(cracks);

  return group;
}

function createGoalGroup(x: number, y: number, w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `goal-${x}-${y}`;
  group.position.set(boardToWorldX(x, w), 0, boardToWorldZ(y, h));

  const coreGeom = new THREE.PlaneGeometry(TILE_SIZE * 0.62, TILE_SIZE * 0.62);
  const coreMat = new THREE.MeshStandardMaterial({
    color: materials3D.goal.core.color,
    roughness: materials3D.goal.core.roughness,
    metalness: materials3D.goal.core.metalness,
    emissive: materials3D.goal.core.emissive,
    emissiveIntensity: materials3D.goal.core.emissiveIntensity,
  });
  const core = new THREE.Mesh(coreGeom, coreMat);
  core.name = 'goal-core';
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.012;
  group.add(core);

  const ringGeom = new THREE.RingGeometry(0.32, 0.44, 32);
  const ringMat = new THREE.MeshStandardMaterial({
    color: materials3D.goal.rim.color,
    roughness: materials3D.goal.rim.roughness,
    metalness: materials3D.goal.rim.metalness,
    emissive: materials3D.goal.rim.emissive,
    emissiveIntensity: materials3D.goal.rim.emissiveIntensity,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.name = 'goal-ring';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.016;
  group.add(ring);

  const beamGeom = new THREE.CylinderGeometry(0.28, 0.36, 1.5, 24, 1, true);
  const beamMat = new THREE.MeshBasicMaterial({
    color: colors.objects.goalAccent,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(beamGeom, beamMat);
  beam.name = 'goal-beam';
  beam.position.y = 0.75;
  group.add(beam);

  return group;
}

function createSoftSwitchGroup(x: number, y: number, w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `switch-soft-${x}-${y}`;
  group.position.set(boardToWorldX(x, w), 0.03, boardToWorldZ(y, h));

  const padGeom = new THREE.CylinderGeometry(0.3, 0.34, 0.06, 28);
  const padMat = new THREE.MeshStandardMaterial({
    color: materials3D.softSwitch.color,
    roughness: materials3D.softSwitch.roughness,
    metalness: materials3D.softSwitch.metalness,
    emissive: materials3D.softSwitch.emissive,
    emissiveIntensity: materials3D.softSwitch.emissiveIntensity,
  });
  const pad = new THREE.Mesh(padGeom, padMat);
  pad.name = `switch-soft-pad-${x}-${y}`;
  group.add(pad);

  return group;
}

function createHeavySwitchGroup(x: number, y: number, w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `switch-heavy-${x}-${y}`;
  group.position.set(boardToWorldX(x, w), 0.03, boardToWorldZ(y, h));

  const baseGeom = new THREE.BoxGeometry(0.66, 0.06, 0.66);
  const baseMat = new THREE.MeshStandardMaterial({
    color: materials3D.heavySwitch.color,
    roughness: materials3D.heavySwitch.roughness,
    metalness: materials3D.heavySwitch.metalness,
    emissive: materials3D.heavySwitch.emissive,
    emissiveIntensity: materials3D.heavySwitch.emissiveIntensity,
  });
  const base = new THREE.Mesh(baseGeom, baseMat);
  base.name = `switch-heavy-pad-${x}-${y}`;
  group.add(base);

  const barGeom = new THREE.BoxGeometry(0.52, 0.03, 0.1);
  const barMat = new THREE.MeshStandardMaterial({
    color: colors.textPrimary,
    roughness: 0.3,
    metalness: 0.1,
  });
  const barA = new THREE.Mesh(barGeom, barMat);
  barA.name = `switch-heavy-x-a-${x}-${y}`;
  barA.position.y = 0.04;
  barA.rotation.y = Math.PI / 4;

  const barB = new THREE.Mesh(barGeom, barMat);
  barB.name = `switch-heavy-x-b-${x}-${y}`;
  barB.position.y = 0.04;
  barB.rotation.y = -Math.PI / 4;

  group.add(barA, barB);
  return group;
}

function createSplitterGroup(x: number, y: number, w: number, h: number): THREE.Group {
  const group = new THREE.Group();
  group.name = `splitter-${x}-${y}`;
  group.position.set(boardToWorldX(x, w), 0.025, boardToWorldZ(y, h));

  const padGeom = new THREE.CylinderGeometry(0.36, 0.4, 0.05, 6);
  const padMat = new THREE.MeshStandardMaterial({
    color: materials3D.splitter.color,
    roughness: materials3D.splitter.roughness,
    metalness: materials3D.splitter.metalness,
    emissive: materials3D.splitter.emissive,
    emissiveIntensity: materials3D.splitter.emissiveIntensity,
  });
  const pad = new THREE.Mesh(padGeom, padMat);
  pad.name = `splitter-pad-${x}-${y}`;
  group.add(pad);

  return group;
}

function createBridgeVisual(
  bridgeId: number,
  cells: ReadonlyArray<readonly [number, number]>,
  w: number,
  h: number,
): BridgeVisual {
  const openGroup = new THREE.Group();
  openGroup.name = `bridge-open-${bridgeId}`;

  const closedGroup = new THREE.Group();
  closedGroup.name = `bridge-closed-${bridgeId}`;

  const openMat = new THREE.MeshStandardMaterial({
    color: materials3D.bridge.color,
    roughness: materials3D.bridge.roughness,
    metalness: materials3D.bridge.metalness,
    transparent: true,
    opacity: 0.85,
  });

  const closedMat = new THREE.LineDashedMaterial({
    color: colors.objects.bridge,
    dashSize: 0.14,
    gapSize: 0.09,
  });

  for (const [cx, cy] of cells) {
    const wx = boardToWorldX(cx, w);
    const wz = boardToWorldZ(cy, h);

    const tileGeom = new THREE.BoxGeometry(TILE_SIZE * 0.94, TILE_HEIGHT * 0.72, TILE_SIZE * 0.94);
    const tileMesh = new THREE.Mesh(tileGeom, openMat);
    tileMesh.name = `bridge-${bridgeId}-cell-${cx}-${cy}`;
    tileMesh.position.set(wx, -TILE_HEIGHT * 0.36, wz);
    openGroup.add(tileMesh);

    const edgeGeom = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(TILE_SIZE * 0.9, 0.04, TILE_SIZE * 0.9),
    );
    const outline = new THREE.LineSegments(edgeGeom, closedMat);
    outline.computeLineDistances();
    outline.name = `bridge-${bridgeId}-outline-${cx}-${cy}`;
    outline.position.set(wx, -0.02, wz);
    closedGroup.add(outline);
  }

  return { bridgeId, openGroup, closedGroup };
}

function createCubeVisual(index: 0 | 1): CubeVisual {
  const group = new THREE.Group();
  group.name = `cube-${index}`;
  group.visible = false;

  const cubeGeom = new THREE.BoxGeometry(CUBE_SIZE, CUBE_SIZE, CUBE_SIZE);
  const cubeMat = new THREE.MeshStandardMaterial({
    color: materials3D.cubes.color,
    roughness: materials3D.cubes.roughness,
    metalness: materials3D.cubes.metalness,
    emissive: materials3D.cubes.emissive,
    emissiveIntensity: materials3D.cubes.emissiveIntensity,
  });
  const mesh = new THREE.Mesh(cubeGeom, cubeMat);
  mesh.name = `cube-mesh-${index}`;
  mesh.position.y = CUBE_SIZE / 2;
  group.add(mesh);

  const glowGeom = new THREE.RingGeometry(0.48, 0.62, 24);
  const glowMat = new THREE.MeshBasicMaterial({
    color: colors.textPrimary,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const glowRing = new THREE.Mesh(glowGeom, glowMat);
  glowRing.name = `cube-active-glow-${index}`;
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.03;
  group.add(glowRing);

  const chevronGeom = new THREE.ConeGeometry(0.18, 0.3, 4);
  const chevronMat = new THREE.MeshBasicMaterial({ color: colors.textPrimary });
  const chevron = new THREE.Mesh(chevronGeom, chevronMat);
  chevron.name = `cube-active-chevron-${index}`;
  chevron.rotation.x = Math.PI;
  chevron.position.y = CUBE_SIZE + 0.42;
  group.add(chevron);

  return { group, mesh, glowRing, chevron };
}

/**
 * Fits the orthographic frustum to the viewport aspect ratio so tiles stay square on non-square screens.
 * The board always fits fully: the shorter screen axis keeps the base span, the longer one is widened.
 */
export function fitCameraToAspect(graph: BoardSceneGraph, aspect: number): void {
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const span = Math.max(graph.width, graph.height) * 0.9 + 2;
  const halfW = safeAspect >= 1 ? span * safeAspect : span;
  const halfH = safeAspect >= 1 ? span : span / safeAspect;
  const cam = graph.camera;
  cam.left = -halfW;
  cam.right = halfW;
  cam.top = halfH;
  cam.bottom = -halfH;
  cam.updateProjectionMatrix();
}

/**
 * Builds the full isometric Three.js scene graph headlessly for any compiled level.
 */
export function buildBoardScene(compiled: CompiledLevel): BoardSceneGraph {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(colors.backgroundBottom);

  const span = Math.max(compiled.W, compiled.H) * 0.9 + 2;
  const camera = new THREE.OrthographicCamera(-span, span, span, -span, 0.1, 100);
  camera.position.set(12, 14, 12);
  camera.lookAt(0, 0, 0);

  const ambientLight = new THREE.AmbientLight(colors.textPrimary, 0.72);
  const keyLight = new THREE.DirectionalLight(colors.textPrimary, 0.95);
  keyLight.position.set(8, 16, 10);
  const rimLight = new THREE.DirectionalLight(colors.objects.goalAccent, 0.35);
  rimLight.position.set(-10, 8, -8);
  scene.add(ambientLight, keyLight, rimLight);

  const boardGroup = new THREE.Group();
  boardGroup.name = 'board-root';
  const tilesGroup = new THREE.Group();
  tilesGroup.name = 'tiles-group';
  boardGroup.add(tilesGroup);

  const normalTiles: THREE.Mesh[] = [];
  const fragileTiles: THREE.Group[] = [];

  for (let y = 0; y < compiled.H; y++) {
    for (let x = 0; x < compiled.W; x++) {
      const idx = y * compiled.W + x;
      const cellKind = compiled.kind[idx] ?? 0;
      const bridgeIdx = compiled.bridgeOf[idx] ?? -1;
      if (cellKind === 0 || bridgeIdx >= 0) continue;

      if (cellKind === 1) {
        const mesh = createNormalTileMesh(x, y, compiled.W, compiled.H);
        normalTiles.push(mesh);
        tilesGroup.add(mesh);
      } else if (cellKind === 2) {
        const group = createFragileTileGroup(x, y, compiled.W, compiled.H);
        fragileTiles.push(group);
        tilesGroup.add(group);
      }
    }
  }

  const bridges: BridgeVisual[] = [];
  for (const b of compiled.def.bridges ?? []) {
    const visual = createBridgeVisual(b.id, b.cells, compiled.W, compiled.H);
    bridges.push(visual);
    boardGroup.add(visual.openGroup, visual.closedGroup);
  }

  const softSwitches: THREE.Group[] = [];
  const heavySwitches: THREE.Group[] = [];
  for (const sw of compiled.def.switches ?? []) {
    if (sw.type === 'soft') {
      const g = createSoftSwitchGroup(sw.x, sw.y, compiled.W, compiled.H);
      softSwitches.push(g);
      boardGroup.add(g);
    } else {
      const g = createHeavySwitchGroup(sw.x, sw.y, compiled.W, compiled.H);
      heavySwitches.push(g);
      boardGroup.add(g);
    }
  }

  const splitters: THREE.Group[] = [];
  for (const sp of compiled.def.splitters ?? []) {
    const g = createSplitterGroup(sp.x, sp.y, compiled.W, compiled.H);
    splitters.push(g);
    boardGroup.add(g);
  }

  const goalX = compiled.goal % compiled.W;
  const goalY = Math.floor(compiled.goal / compiled.W);
  const goalGroup = createGoalGroup(goalX, goalY, compiled.W, compiled.H);
  boardGroup.add(goalGroup);

  const blockGeom = new THREE.BoxGeometry(BLOCK_WIDTH, BLOCK_HEIGHT, BLOCK_WIDTH);
  const blockMat = new THREE.MeshStandardMaterial({
    color: materials3D.block.color,
    roughness: materials3D.block.roughness,
    metalness: materials3D.block.metalness,
  });
  const blockMesh = new THREE.Mesh(blockGeom, blockMat);
  blockMesh.name = 'player-block';
  boardGroup.add(blockMesh);

  const cube0 = createCubeVisual(0);
  const cube1 = createCubeVisual(1);
  boardGroup.add(cube0.group, cube1.group);

  const hintOverlayGroup = new THREE.Group();
  hintOverlayGroup.name = 'hint-overlay';
  boardGroup.add(hintOverlayGroup);

  scene.add(boardGroup);

  const graph: BoardSceneGraph = {
    scene,
    camera,
    boardGroup,
    tilesGroup,
    normalTiles,
    fragileTiles,
    bridges,
    softSwitches,
    heavySwitches,
    splitters,
    goalGroup,
    blockMesh,
    cubes: [cube0, cube1],
    hintOverlayGroup,
    width: compiled.W,
    height: compiled.H,
    isDesaturated: false,
  };

  updateBoardScene(graph, compiled, initState(compiled));
  return graph;
}

/**
 * Updates block/cubes transforms and bridge open/closed states from a packed @blockgame/core state.
 */
export function updateBoardScene(
  graph: BoardSceneGraph,
  compiled: CompiledLevel,
  state: number,
  hintOverlay?: HintResponse | null,
): StateDescription {
  const desc = describe(compiled, state);

  // Update bridges open/closed visuals
  const openSet = new Set<number>(desc.open);
  for (const bridge of graph.bridges) {
    const isOpen = openSet.has(bridge.bridgeId);
    bridge.openGroup.visible = isOpen;
    bridge.closedGroup.visible = !isOpen;
  }

  if (desc.mode === 'block') {
    graph.blockMesh.visible = true;
    graph.cubes[0].group.visible = false;
    graph.cubes[1].group.visible = false;

    const first = desc.cells[0]!;
    if (desc.cells.length === 1) {
      // Standing upright (1x2x1)
      graph.blockMesh.position.set(
        boardToWorldX(first[0], graph.width),
        BLOCK_HEIGHT / 2,
        boardToWorldZ(first[1], graph.height),
      );
      graph.blockMesh.rotation.set(0, 0, 0);
    } else {
      const second = desc.cells[1]!;
      const midX = (first[0] + second[0]) / 2;
      const midY = (first[1] + second[1]) / 2;
      const lyingAlongX = first[1] === second[1];
      graph.blockMesh.position.set(
        boardToWorldX(midX, graph.width),
        BLOCK_WIDTH / 2,
        boardToWorldZ(midY, graph.height),
      );
      graph.blockMesh.rotation.set(lyingAlongX ? 0 : Math.PI / 2, 0, lyingAlongX ? Math.PI / 2 : 0);
    }
  } else {
    graph.blockMesh.visible = false;
    for (let i = 0; i < 2; i++) {
      const cube = graph.cubes[i]!;
      const cell = desc.cells[i]!;
      const isActive = desc.act === i;
      cube.group.visible = true;
      cube.group.position.set(
        boardToWorldX(cell[0], graph.width),
        0,
        boardToWorldZ(cell[1], graph.height),
      );
      cube.glowRing.visible = isActive;
      cube.chevron.visible = isActive;
    }
  }

  if (hintOverlay !== undefined) {
    updateHintOverlay(graph, hintOverlay);
  }

  return desc;
}

/**
 * Renders Tier 1 arrow, Tier 2 numbered 1-2-3 arrows, Tier 3 full path, or dead-end desaturation.
 */
export function updateHintOverlay(graph: BoardSceneGraph, hintData: HintResponse | null): void {
  graph.hintOverlayGroup.clear();

  if (!hintData || hintData.status === 'won') {
    setDeadEndDesaturation(graph, false);
    return;
  }

  if (hintData.status === 'dead') {
    setDeadEndDesaturation(graph, true);
    return;
  }

  setDeadEndDesaturation(graph, false);

  const arrowColor =
    hintData.tier === 'next_move'
      ? colors.coin
      : hintData.tier === 'next_3_moves'
        ? colors.objects.goalAccent
        : colors.objects.splitter;

  const linePoints: THREE.Vector3[] = [];
  for (const stepItem of hintData.steps) {
    const fx = boardToWorldX(stepItem.from[0], graph.width);
    const fz = boardToWorldZ(stepItem.from[1], graph.height);
    const tx = boardToWorldX(stepItem.to[0], graph.width);
    const tz = boardToWorldZ(stepItem.to[1], graph.height);

    const markerGeom = new THREE.ConeGeometry(0.16, 0.34, 4);
    const markerMat = new THREE.MeshBasicMaterial({ color: arrowColor });
    const marker = new THREE.Mesh(markerGeom, markerMat);
    marker.name = `hint-arrow-${hintData.tier}-${stepItem.stepIndex}`;
    marker.position.set((fx + tx) / 2, 0.32, (fz + tz) / 2);
    marker.rotation.x = Math.PI / 2;
    marker.rotation.z = Math.atan2(tx - fx, tz - fz);
    marker.userData = {
      stepNumber: stepItem.stepIndex,
      move: stepItem.move,
      tier: hintData.tier,
    };
    graph.hintOverlayGroup.add(marker);

    linePoints.push(new THREE.Vector3(fx, 0.2, fz), new THREE.Vector3(tx, 0.2, tz));
  }

  if (linePoints.length >= 2) {
    const pathGeom = new THREE.BufferGeometry().setFromPoints(linePoints);
    const pathMat = new THREE.LineBasicMaterial({ color: arrowColor });
    const pathLine = new THREE.LineSegments(pathGeom, pathMat);
    pathLine.name = `hint-path-${hintData.tier}`;
    graph.hintOverlayGroup.add(pathLine);
  }
}

/**
 * Applies or clears cool-grey board desaturation when a position is unsolvable (D07/D08).
 */
export function setDeadEndDesaturation(graph: BoardSceneGraph, enabled: boolean): void {
  graph.isDesaturated = enabled;
  const targetTop = enabled ? DEAD_END_TINT_HEX : materials3D.normalTile.top.color;
  const targetFragile = enabled ? DEAD_END_TINT_HEX : materials3D.fragileTile.color;

  for (const tile of graph.normalTiles) {
    if (Array.isArray(tile.material)) {
      const topMat = tile.material[2];
      if (topMat instanceof THREE.MeshStandardMaterial) {
        topMat.color.set(targetTop);
      }
    }
  }
  for (const fragileGroup of graph.fragileTiles) {
    const body = fragileGroup.children[0];
    if (body instanceof THREE.Mesh && body.material instanceof THREE.MeshStandardMaterial) {
      body.material.color.set(targetFragile);
    }
  }
}

function centerOfState(desc: StateDescription): readonly [number, number] {
  if (desc.mode === 'block') {
    const a = desc.cells[0]!;
    if (desc.cells.length === 1) return [a[0], a[1]];
    const b = desc.cells[1]!;
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  }
  const active = desc.cells[desc.act]!;
  return [active[0], active[1]];
}

/**
 * Pure animation pose calculator for standing<->lying roll transitions, cube steps, and falls.
 */
export function computeRollAnimation(input: RollAnimationInput): RollAnimationPose {
  const t = Math.max(0, Math.min(1, input.progress));
  const [fx, fy] = centerOfState(input.from);
  const [tx, ty] = centerOfState(input.to);

  if (input.kind === 'fall') {
    const dx = input.move === 'L' ? -1 : input.move === 'R' ? 1 : 0;
    const dy = input.move === 'U' ? -1 : input.move === 'D' ? 1 : 0;
    const x = fx + dx * t * 1.1;
    const z = fy + dy * t * 1.1;
    const y = BLOCK_WIDTH / 2 - t * t * 4.5;
    const rotZ = -dx * t * Math.PI * 0.85;
    const rotX = dy * t * Math.PI * 0.85;
    return {
      kind: 'fall',
      position: [x, y, z],
      rotation: [rotX, 0, rotZ],
      scale: [1, 1, 1],
      opacity: Math.max(0, 1 - t * 0.9),
    };
  }

  if (input.kind === 'cube_step') {
    const x = fx + (tx - fx) * t;
    const z = fy + (ty - fy) * t;
    const hop = Math.sin(t * Math.PI) * 0.28;
    return {
      kind: 'cube_step',
      position: [x, CUBE_SIZE / 2 + hop, z],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      opacity: 1,
    };
  }

  if (input.kind === 'roll') {
    const x = fx + (tx - fx) * t;
    const z = fy + (ty - fy) * t;
    const fromStanding = input.from.mode === 'block' && input.from.cells.length === 1;
    const toStanding = input.to.mode === 'block' && input.to.cells.length === 1;
    const startY = fromStanding ? BLOCK_HEIGHT / 2 : BLOCK_WIDTH / 2;
    const endY = toStanding ? BLOCK_HEIGHT / 2 : BLOCK_WIDTH / 2;
    const arcLift = Math.sin(t * Math.PI) * 0.24;
    const y = startY + (endY - startY) * t + arcLift;

    const dx = input.move === 'L' ? -1 : input.move === 'R' ? 1 : 0;
    const dy = input.move === 'U' ? -1 : input.move === 'D' ? 1 : 0;
    const rotX = dy * t * (Math.PI / 2);
    const rotZ = -dx * t * (Math.PI / 2);

    return {
      kind: 'roll',
      position: [x, y, z],
      rotation: [rotX, 0, rotZ],
      scale: [1, 1, 1],
      opacity: 1,
    };
  }

  return {
    kind: 'idle',
    position: [tx, BLOCK_HEIGHT / 2, ty],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    opacity: 1,
  };
}
