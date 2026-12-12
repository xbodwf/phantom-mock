import { CorePalette, TonalPalette } from '@poupe/material-color-utilities';

export const DEFAULT_SEED = '#5b4ef5';

export interface Md3Colors {
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;

  secondary: string;
  onSecondary: string;
  secondaryContainer: string;
  onSecondaryContainer: string;

  tertiary: string;
  onTertiary: string;
  tertiaryContainer: string;
  onTertiaryContainer: string;

  error: string;
  onError: string;
  errorContainer: string;
  onErrorContainer: string;

  surface: string;
  onSurface: string;
  surfaceVariant: string;
  onSurfaceVariant: string;
  surfaceDim: string;
  surfaceBright: string;
  surfaceContainerLowest: string;
  surfaceContainerLow: string;
  surfaceContainer: string;
  surfaceContainerHigh: string;
  surfaceContainerHighest: string;

  outline: string;
  outlineVariant: string;

  inverseSurface: string;
  inverseOnSurface: string;
  inversePrimary: string;

  scrim: string;
  shadow: string;
}

function hex(argb: number): string {
  return `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`;
}

function argbFromSeed(seed: string): number {
  const clean = /^#[0-9a-fA-F]{6}$/.test(seed) ? seed : DEFAULT_SEED;
  return 0xff000000 | parseInt(clean.slice(1), 16);
}

export function md3Colors(mode: 'light' | 'dark', seed: string = DEFAULT_SEED): Md3Colors {
  const p = CorePalette.of(argbFromSeed(seed));
  const hue = p.a1.hue;
  p.n1 = TonalPalette.fromHueAndChroma(hue, 10);
  p.n2 = TonalPalette.fromHueAndChroma(hue, 20);

  const map = { a1: p.a1, a2: p.a2, a3: p.a3, n1: p.n1, n2: p.n2, err: p.error };
  const t = (palette: keyof typeof map, tone: number) => hex(map[palette].tone(tone));

  if (mode === 'light') {
    return {
      primary: t('a1', 40),
      onPrimary: t('a1', 100),
      primaryContainer: t('a1', 90),
      onPrimaryContainer: t('a1', 10),

      secondary: t('a2', 40),
      onSecondary: t('a2', 100),
      secondaryContainer: t('a2', 90),
      onSecondaryContainer: t('a2', 10),

      tertiary: t('a3', 40),
      onTertiary: t('a3', 100),
      tertiaryContainer: t('a3', 90),
      onTertiaryContainer: t('a3', 10),

      error: t('err', 40),
      onError: t('err', 100),
      errorContainer: t('err', 90),
      onErrorContainer: t('err', 10),

      surface: t('n1', 98),
      onSurface: t('n1', 10),
      surfaceVariant: t('n2', 90),
      onSurfaceVariant: t('n2', 30),
      surfaceDim: t('n1', 87),
      surfaceBright: t('n1', 98),
      surfaceContainerLowest: t('n1', 100),
      surfaceContainerLow: t('n1', 96),
      surfaceContainer: t('n1', 94),
      surfaceContainerHigh: t('n1', 92),
      surfaceContainerHighest: t('n1', 90),

      outline: t('n2', 50),
      outlineVariant: t('n2', 80),

      inverseSurface: t('n1', 20),
      inverseOnSurface: t('n1', 95),
      inversePrimary: t('a1', 80),

      scrim: t('n1', 0),
      shadow: t('n1', 0),
    };
  }

  return {
    primary: t('a1', 80),
    onPrimary: t('a1', 20),
    primaryContainer: t('a1', 30),
    onPrimaryContainer: t('a1', 90),

    secondary: t('a2', 80),
    onSecondary: t('a2', 20),
    secondaryContainer: t('a2', 30),
    onSecondaryContainer: t('a2', 90),

    tertiary: t('a3', 80),
    onTertiary: t('a3', 20),
    tertiaryContainer: t('a3', 30),
    onTertiaryContainer: t('a3', 90),

    error: t('err', 80),
    onError: t('err', 20),
    errorContainer: t('err', 30),
    onErrorContainer: t('err', 90),

    surface: t('n1', 6),
    onSurface: t('n1', 90),
    surfaceVariant: t('n2', 30),
    onSurfaceVariant: t('n2', 80),
    surfaceDim: t('n1', 6),
    surfaceBright: t('n1', 24),
    surfaceContainerLowest: t('n1', 4),
    surfaceContainerLow: t('n1', 10),
    surfaceContainer: t('n1', 12),
    surfaceContainerHigh: t('n1', 17),
    surfaceContainerHighest: t('n1', 22),

    outline: t('n2', 60),
    outlineVariant: t('n2', 30),

    inverseSurface: t('n1', 90),
    inverseOnSurface: t('n1', 20),
    inversePrimary: t('a1', 40),

    scrim: t('n1', 0),
    shadow: t('n1', 0),
  };
}

export const stateLayer = {
  hover: 0.08,
  focus: 0.1,
  pressed: 0.1,
  dragged: 0.16,
} as const;

export const shapeScale = {
  none: 0,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  lgIncreased: 20,
  xl: 28,
  xxl: 32,
  full: 9999,
} as const;

export const APP_BAR_HEIGHT = 64;

export const weight = {
  regular: 450,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
} as const;
