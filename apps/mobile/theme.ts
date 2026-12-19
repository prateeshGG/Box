// Strict TypeScript design tokens and component styles for Blockgame mobile UI & 3D materials.
// Source of truth: design/style.md

export interface GradientColors {
  readonly start: string;
  readonly end: string;
}

export interface TypographyStyle {
  readonly fontFamily: string;
  readonly fontSize: number;
  readonly fontWeight: '600' | '700' | '800';
  readonly lineHeight: number;
  readonly letterSpacing: number;
  readonly color: string;
  readonly textTransform?: 'uppercase' | 'none';
}

export interface GlassPanelStyle {
  readonly backgroundColor: string;
  readonly borderWidth: number;
  readonly borderColor: string;
  readonly borderRadius: number;
  readonly padding: number;
}

export interface PrimaryButtonStyle {
  readonly borderRadius: number;
  readonly gradient: GradientColors;
  readonly textColor: string;
  readonly paddingVertical: number;
  readonly paddingHorizontal: number;
}

export interface SecondaryButtonStyle {
  readonly borderRadius: number;
  readonly backgroundColor: string;
  readonly borderWidth: number;
  readonly borderColor: string;
  readonly textColor: string;
  readonly paddingVertical: number;
  readonly paddingHorizontal: number;
}

export interface DestructiveButtonStyle {
  readonly borderRadius: number;
  readonly backgroundColor: string;
  readonly textColor: string;
  readonly paddingVertical: number;
  readonly paddingHorizontal: number;
}

export interface CoinPillStyle {
  readonly borderRadius: number;
  readonly backgroundColor: string;
  readonly borderWidth: number;
  readonly borderColor: string;
  readonly iconColor: string;
  readonly textColor: string;
  readonly paddingVertical: number;
  readonly paddingHorizontal: number;
  readonly gap: number;
}

export interface StarRowStyle {
  readonly filledColor: string;
  readonly emptyColor: string;
  readonly gap: number;
  readonly starSize: number;
}

export interface MaterialToken {
  readonly color: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly emissive?: string;
  readonly emissiveIntensity?: number;
}

export interface DualToneMaterialToken {
  readonly top: MaterialToken;
  readonly side: MaterialToken;
}

export interface GoalMaterialToken {
  readonly core: MaterialToken;
  readonly rim: MaterialToken;
}

export const colors = {
  backgroundTop: '#5B4FD6',
  backgroundBottom: '#F4A77A',
  backgroundGradient: {
    start: '#5B4FD6',
    end: '#F4A77A',
  } satisfies GradientColors,

  glassFill: 'rgba(12, 9, 34, 0.66)',
  glassBorder: 'rgba(255, 207, 122, 0.42)',

  textPrimary: '#FFFFFF',
  textOnPrimary: '#0F172A',

  primaryGradient: {
    start: '#FFD166',
    end: '#FF9F43',
  } satisfies GradientColors,
  destructive: '#F43F5E',

  coin: '#FACC15',
  starFilled: '#FACC15',
  starEmpty: '#475569',

  objects: {
    block: '#F59E0B',
    normalTileTop: '#CBD5E1',
    normalTileSide: '#64748B',
    fragileTile: '#D6A56B',
    goalCore: '#E0F2FE',
    goalAccent: '#22D3EE',
    softSwitch: '#38BDF8',
    heavySwitch: '#F43F5E',
    bridge: '#14B8A6',
    splitter: '#8B5CF6',
    cubes: '#22D3EE',
  },
} as const;

export const radii = {
  sm: 12,
  md: 18,
  glassPanel: 22,
  pill: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const fontFamilies = {
  display: 'Baloo, Nunito, sans-serif',
  body: 'Nunito, Baloo, sans-serif',
} as const;

export const typography = {
  heading: {
    fontFamily: fontFamilies.display,
    fontSize: 28,
    fontWeight: '800',
    lineHeight: 34,
    letterSpacing: 1.8,
    color: colors.textPrimary,
    textTransform: 'uppercase',
  } satisfies TypographyStyle,
  subheading: {
    fontFamily: fontFamilies.display,
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    letterSpacing: 1.4,
    color: colors.textPrimary,
    textTransform: 'uppercase',
  } satisfies TypographyStyle,
  body: {
    fontFamily: fontFamilies.body,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    letterSpacing: 0.2,
    color: colors.textPrimary,
    textTransform: 'none',
  } satisfies TypographyStyle,
  button: {
    fontFamily: fontFamilies.display,
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
    letterSpacing: 1.2,
    color: colors.textOnPrimary,
    textTransform: 'uppercase',
  } satisfies TypographyStyle,
  caption: {
    fontFamily: fontFamilies.body,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
    letterSpacing: 0.8,
    color: colors.textPrimary,
    textTransform: 'uppercase',
  } satisfies TypographyStyle,
} as const;

export const components = {
  glassPanel: {
    backgroundColor: colors.glassFill,
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
    borderRadius: radii.glassPanel,
    padding: spacing.lg,
  } satisfies GlassPanelStyle,

  primaryButton: {
    borderRadius: radii.pill,
    gradient: colors.primaryGradient,
    textColor: colors.textOnPrimary,
    paddingVertical: 14,
    paddingHorizontal: 28,
  } satisfies PrimaryButtonStyle,

  secondaryButton: {
    borderRadius: radii.pill,
    backgroundColor: colors.glassFill,
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
    textColor: colors.textPrimary,
    paddingVertical: 14,
    paddingHorizontal: 28,
  } satisfies SecondaryButtonStyle,

  destructiveButton: {
    borderRadius: radii.pill,
    backgroundColor: colors.destructive,
    textColor: colors.textPrimary,
    paddingVertical: 14,
    paddingHorizontal: 28,
  } satisfies DestructiveButtonStyle,

  coinPill: {
    borderRadius: radii.pill,
    backgroundColor: colors.glassFill,
    borderWidth: 1.5,
    borderColor: colors.glassBorder,
    iconColor: colors.coin,
    textColor: colors.textPrimary,
    paddingVertical: 8,
    paddingHorizontal: 14,
    gap: spacing.sm,
  } satisfies CoinPillStyle,

  starRow: {
    filledColor: colors.starFilled,
    emptyColor: colors.starEmpty,
    gap: spacing.sm,
    starSize: 28,
  } satisfies StarRowStyle,
} as const;

export const materials3D = {
  block: {
    color: colors.objects.block,
    roughness: 0.35,
    metalness: 0.15,
  } satisfies MaterialToken,

  normalTile: {
    top: {
      color: colors.objects.normalTileTop,
      roughness: 0.65,
      metalness: 0.05,
    },
    side: {
      color: colors.objects.normalTileSide,
      roughness: 0.75,
      metalness: 0.08,
    },
  } satisfies DualToneMaterialToken,

  fragileTile: {
    color: colors.objects.fragileTile,
    roughness: 0.78,
    metalness: 0.04,
  } satisfies MaterialToken,

  goal: {
    core: {
      color: colors.objects.goalCore,
      roughness: 0.25,
      metalness: 0.1,
      emissive: colors.objects.goalAccent,
      emissiveIntensity: 0.35,
    },
    rim: {
      color: colors.objects.goalAccent,
      roughness: 0.2,
      metalness: 0.25,
      emissive: colors.objects.goalAccent,
      emissiveIntensity: 0.6,
    },
  } satisfies GoalMaterialToken,

  softSwitch: {
    color: colors.objects.softSwitch,
    roughness: 0.3,
    metalness: 0.2,
    emissive: colors.objects.softSwitch,
    emissiveIntensity: 0.25,
  } satisfies MaterialToken,

  heavySwitch: {
    color: colors.objects.heavySwitch,
    roughness: 0.3,
    metalness: 0.25,
    emissive: colors.objects.heavySwitch,
    emissiveIntensity: 0.25,
  } satisfies MaterialToken,

  bridge: {
    color: colors.objects.bridge,
    roughness: 0.45,
    metalness: 0.2,
  } satisfies MaterialToken,

  splitter: {
    color: colors.objects.splitter,
    roughness: 0.28,
    metalness: 0.22,
    emissive: colors.objects.splitter,
    emissiveIntensity: 0.3,
  } satisfies MaterialToken,

  cubes: {
    color: colors.objects.cubes,
    roughness: 0.3,
    metalness: 0.18,
    emissive: colors.objects.cubes,
    emissiveIntensity: 0.2,
  } satisfies MaterialToken,
} as const;

export const theme = {
  colors,
  radii,
  spacing,
  fontFamilies,
  typography,
  components,
  materials3D,
} as const;

export type Theme = typeof theme;
export default theme;

/** Raised, tactile look for buttons and panels (thick lower edge plus drop shadow). */
export const raised = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 5 },
  shadowOpacity: 0.55,
  shadowRadius: 6,
  elevation: 9,
  borderBottomWidth: 5,
  borderBottomColor: 'rgba(0, 0, 0, 0.6)',
} as const;

export const raisedGold = { ...raised, borderBottomColor: '#b45309' } as const;
