import { createTheme, alpha, type Theme } from '@mui/material/styles';
import { md3Colors, shapeScale, weight, DEFAULT_SEED } from './md3';

declare module '@mui/material/styles' {
  interface Palette {
    tertiary: Palette['primary'];
    primaryContainer: string;
    onPrimaryContainer: string;
    secondaryContainer: string;
    onSecondaryContainer: string;
    tertiaryContainer: string;
    onTertiaryContainer: string;
    errorContainer: string;
    onErrorContainer: string;
    surfaceVariant: string;
    onSurfaceVariant: string;
    surfaceContainerLowest: string;
    surfaceContainerLow: string;
    surfaceContainer: string;
    surfaceContainerHigh: string;
    surfaceContainerHighest: string;
    surfaceDim: string;
    surfaceBright: string;
    outline: string;
    outlineVariant: string;
    inverseSurface: string;
    inverseOnSurface: string;
    inversePrimary: string;
    scrim: string;
  }
  interface PaletteOptions {
    tertiary?: PaletteOptions['primary'];
    primaryContainer?: string;
    onPrimaryContainer?: string;
    secondaryContainer?: string;
    onSecondaryContainer?: string;
    tertiaryContainer?: string;
    onTertiaryContainer?: string;
    errorContainer?: string;
    onErrorContainer?: string;
    surfaceVariant?: string;
    onSurfaceVariant?: string;
    surfaceContainerLowest?: string;
    surfaceContainerLow?: string;
    surfaceContainer?: string;
    surfaceContainerHigh?: string;
    surfaceContainerHighest?: string;
    surfaceDim?: string;
    surfaceBright?: string;
    outline?: string;
    outlineVariant?: string;
    inverseSurface?: string;
    inverseOnSurface?: string;
    inversePrimary?: string;
    scrim?: string;
  }
}

const EMPHASIZED = 'cubic-bezier(0.2, 0, 0, 1)';

export function createMd3Theme(resolvedMode: 'light' | 'dark', seed: string = DEFAULT_SEED): Theme {
  const c = md3Colors(resolvedMode, seed);

  return createTheme({
    cssVariables: true,
    palette: {
      mode: resolvedMode,
      primary: {
        main: c.primary,
        contrastText: c.onPrimary,
        light: c.primaryContainer,
        dark: c.inversePrimary,
      },
      secondary: { main: c.secondary, contrastText: c.onSecondary },
      tertiary: { main: c.tertiary, contrastText: c.onTertiary },
      error: { main: c.error, contrastText: c.onError },
      warning: {
        main: resolvedMode === 'dark' ? '#fbbf24' : '#d97706',
        contrastText: resolvedMode === 'dark' ? '#1f1600' : '#ffffff',
      },
      success: {
        main: resolvedMode === 'dark' ? '#34d399' : '#059669',
        contrastText: resolvedMode === 'dark' ? '#002114' : '#ffffff',
      },
      info: { main: c.primary, contrastText: c.onPrimary },
      background: {
        default: c.surface,
        paper: c.surfaceContainerLow,
      },
      text: {
        primary: c.onSurface,
        secondary: c.onSurfaceVariant,
      },
      divider: c.outlineVariant,
      primaryContainer: c.primaryContainer,
      onPrimaryContainer: c.onPrimaryContainer,
      secondaryContainer: c.secondaryContainer,
      onSecondaryContainer: c.onSecondaryContainer,
      tertiaryContainer: c.tertiaryContainer,
      onTertiaryContainer: c.onTertiaryContainer,
      errorContainer: c.errorContainer,
      onErrorContainer: c.onErrorContainer,
      surfaceVariant: c.surfaceVariant,
      onSurfaceVariant: c.onSurfaceVariant,
      surfaceContainerLowest: c.surfaceContainerLowest,
      surfaceContainerLow: c.surfaceContainerLow,
      surfaceContainer: c.surfaceContainer,
      surfaceContainerHigh: c.surfaceContainerHigh,
      surfaceContainerHighest: c.surfaceContainerHighest,
      surfaceDim: c.surfaceDim,
      surfaceBright: c.surfaceBright,
      outline: c.outline,
      outlineVariant: c.outlineVariant,
      inverseSurface: c.inverseSurface,
      inverseOnSurface: c.inverseOnSurface,
      inversePrimary: c.inversePrimary,
      scrim: c.scrim,
    },
    shape: {
      borderRadius: shapeScale.md,
    },
    typography: {
      fontFamily: '"Noto Sans Variable", "Noto Sans SC Variable", "Noto Sans SC", system-ui, -apple-system, "Segoe UI", sans-serif',
      fontSize: 14,
      h1: { fontWeight: weight.extrabold, letterSpacing: '-0.025em' },
      h2: { fontWeight: weight.extrabold, letterSpacing: '-0.02em' },
      h3: { fontWeight: weight.bold, letterSpacing: '-0.015em', fontSize: '1.75rem' },
      h4: { fontWeight: weight.bold, letterSpacing: '-0.015em', fontSize: '1.45rem' },
      h5: { fontWeight: weight.bold, fontSize: '1.15rem' },
      h6: { fontWeight: weight.semibold, fontSize: '0.98rem' },
      subtitle1: { fontWeight: weight.semibold, fontSize: '0.9rem' },
      subtitle2: { fontWeight: weight.semibold, fontSize: '0.825rem' },
      body1: { fontWeight: weight.regular, fontSize: '0.875rem' },
      body2: { fontWeight: weight.regular, fontSize: '0.8125rem' },
      caption: { fontSize: '0.75rem' },
      button: { fontWeight: weight.semibold, textTransform: 'none', fontSize: '0.8125rem' },
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: c.surface,
            color: c.onSurface,
            scrollbarColor: `${c.outlineVariant} transparent`,
          },
        },
      },
      MuiPaper: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            borderRadius: shapeScale.lg,
          },
          outlined: {
            borderColor: c.outlineVariant,
            backgroundColor: c.surfaceContainerLow,
          },
        },
      },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundImage: 'none',
            backgroundColor: c.surfaceContainerLow,
            border: `1px solid ${c.outlineVariant}`,
            borderRadius: shapeScale.lg,
            transition: `border-color 0.2s ${EMPHASIZED}, background-color 0.2s ${EMPHASIZED}, transform 0.2s ${EMPHASIZED}`,
          },
        },
      },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: {
          root: {
            borderRadius: 10,
            paddingInline: 14,
            paddingBlock: 6,
            minHeight: 34,
            transition: `all 0.16s ${EMPHASIZED}`,
          },
          sizeSmall: {
            borderRadius: 8,
            paddingInline: 10,
            paddingBlock: 4,
            minHeight: 28,
            fontSize: '0.775rem',
          },
          containedPrimary: {
            backgroundColor: c.primary,
            color: c.onPrimary,
            '&:hover': {
              backgroundColor: alpha(c.primary, 0.9),
            },
          },
          outlined: {
            borderColor: c.outlineVariant,
          },
        },
      },
      MuiIconButton: {
        styleOverrides: {
          root: {
            borderRadius: shapeScale.md,
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 6,
            fontWeight: weight.medium,
          },
          sizeSmall: {
            height: 22,
            fontSize: '0.72rem',
          },
        },
      },
      MuiDialog: {
        styleOverrides: {
          paper: {
            backgroundColor: c.surfaceContainerHigh,
            border: `1px solid ${c.outlineVariant}`,
            borderRadius: shapeScale.xl,
          },
        },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: shapeScale.md,
            backgroundColor: resolvedMode === 'dark' ? alpha(c.surfaceContainerLowest, 0.65) : c.surfaceContainerLowest,
            '& .MuiOutlinedInput-notchedOutline': {
              borderColor: c.outlineVariant,
            },
            '&:hover .MuiOutlinedInput-notchedOutline': {
              borderColor: c.outline,
            },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottomColor: c.outlineVariant,
          },
          head: {
            fontWeight: weight.semibold,
            color: c.onSurfaceVariant,
            backgroundColor: c.surfaceContainer,
          },
        },
      },
      MuiTabs: {
        styleOverrides: {
          indicator: {
            height: 3,
            borderRadius: '3px 3px 0 0',
          },
        },
      },
      MuiAppBar: {
        defaultProps: { elevation: 0, color: 'transparent' },
        styleOverrides: {
          root: {
            backgroundColor: alpha(c.surfaceContainerLow, 0.86),
            backdropFilter: 'blur(12px)',
            borderBottom: `1px solid ${c.outlineVariant}`,
            borderRadius: 0,
            color: c.onSurface,
          },
        },
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 10,
            marginBlock: 2,
            paddingInline: 12,
            minHeight: 36,
            color: c.onSurfaceVariant,
            '&.Mui-selected': {
              backgroundColor: c.secondaryContainer,
              color: c.onSecondaryContainer,
              fontWeight: weight.semibold,
              '&:hover': {
                backgroundColor: alpha(c.secondaryContainer, 0.9),
              },
            },
          },
        },
      },
      MuiAlert: {
        styleOverrides: {
          root: {
            borderRadius: shapeScale.md,
          },
        },
      },
    },
  });
}
