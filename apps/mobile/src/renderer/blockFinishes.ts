import { FINISHES, type FinishId } from '../storage/shopStore.js';

export type RgbTriple = readonly [number, number, number];

export interface BlockRampPalette {
  readonly deep: RgbTriple;
  readonly right: RgbTriple;
  readonly left: RgbTriple;
  readonly top: RgbTriple;
  readonly spec: RgbTriple;
  readonly rim: string;
  readonly stroke: string;
  readonly ring: string;
}

export interface FinishPalettes {
  readonly id: FinishId;
  readonly active: BlockRampPalette;
  readonly inactive: BlockRampPalette;
}

// Exact preview blockActive & blockInactive palettes from tile_block_reference.html.
// Default Gloss Rose MUST stay pixel-identical to the approved preview.
const PREVIEW_ROSE_ACTIVE: BlockRampPalette = {
  deep: [111, 13, 46],
  right: [158, 20, 67],
  left: [236, 47, 107],
  top: [255, 92, 147],
  spec: [255, 158, 194],
  rim: 'rgba(255, 236, 244, 0.70)',
  stroke: 'rgba(255, 195, 218, 0.18)',
  ring: 'rgba(255, 128, 174, 0.85)',
};

const PREVIEW_ROSE_INACTIVE: BlockRampPalette = {
  deep: [56, 14, 38],
  right: [84, 22, 56],
  left: [124, 36, 82],
  top: [158, 54, 106],
  spec: [188, 84, 136],
  rim: 'rgba(248, 196, 222, 0.28)',
  stroke: 'rgba(232, 152, 192, 0.22)',
  ring: 'rgba(232, 152, 192, 0.0)',
};

function parseHexRgb(hex: string): RgbTriple {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  const n = Number.parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function clampByte(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function mixRgb(a: RgbTriple, b: RgbTriple, t: number): RgbTriple {
  return [
    clampByte(a[0] + (b[0] - a[0]) * t),
    clampByte(a[1] + (b[1] - a[1]) * t),
    clampByte(a[2] + (b[2] - a[2]) * t),
  ];
}

function scaleRgb(c: RgbTriple, factor: number): RgbTriple {
  return [clampByte(c[0] * factor), clampByte(c[1] * factor), clampByte(c[2] * factor)];
}

function rgba(c: RgbTriple, alpha: number): string {
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha.toFixed(2)})`;
}

function deriveFinishPalettes(
  id: FinishId,
  colors: { readonly top: string; readonly left: string; readonly right: string; readonly spec: string },
): FinishPalettes {
  if (id === 'rose') {
    return { id, active: PREVIEW_ROSE_ACTIVE, inactive: PREVIEW_ROSE_INACTIVE };
  }
  const top = parseHexRgb(colors.top);
  const left = parseHexRgb(colors.left);
  const right = parseHexRgb(colors.right);
  const spec = parseHexRgb(colors.spec);
  // Match rose's right->deep darkening ratio (~0.70) so shading matches the pink block
  const deep = scaleRgb(right, 0.70);
  const rimRgb = mixRgb(spec, [255, 255, 255], 0.55);
  const strokeRgb = mixRgb(spec, top, 0.35);
  const ringRgb = mixRgb(top, spec, 0.38);

  const active: BlockRampPalette = {
    deep,
    right,
    left,
    top,
    spec,
    rim: rgba(rimRgb, 0.70),
    stroke: rgba(strokeRgb, 0.18),
    ring: rgba(ringRgb, 0.85),
  };

  // Muted waiting cube in the exact same hue family (never muddy brown)
  const nightTint: RgbTriple = [16, 18, 34];
  const inactive: BlockRampPalette = {
    deep: mixRgb(deep, nightTint, 0.45),
    right: mixRgb(right, nightTint, 0.45),
    left: mixRgb(left, nightTint, 0.46),
    top: mixRgb(top, nightTint, 0.40),
    spec: mixRgb(spec, nightTint, 0.32),
    rim: rgba(mixRgb(spec, [255, 255, 255], 0.35), 0.28),
    stroke: rgba(mixRgb(top, spec, 0.4), 0.22),
    ring: 'rgba(0, 0, 0, 0.0)',
  };

  return { id, active, inactive };
}

export const BLOCK_FINISH_PALETTES: Readonly<Record<FinishId, FinishPalettes>> = {
  rose: deriveFinishPalettes('rose', FINISHES[0].colors),
  obsidian: deriveFinishPalettes('obsidian', FINISHES[1].colors),
  ivory: deriveFinishPalettes('ivory', FINISHES[2].colors),
  glacier: deriveFinishPalettes('glacier', FINISHES[3].colors),
  brass: deriveFinishPalettes('brass', FINISHES[4].colors),
  jade: deriveFinishPalettes('jade', FINISHES[5].colors),
};

export function getBlockFinishPalettes(id: FinishId | string | undefined): FinishPalettes {
  if (id && id in BLOCK_FINISH_PALETTES) {
    return BLOCK_FINISH_PALETTES[id as FinishId];
  }
  return BLOCK_FINISH_PALETTES.rose;
}
