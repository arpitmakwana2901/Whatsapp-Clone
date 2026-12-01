import { useMemo } from 'react';
import { useThemeStore } from '@/store/useThemeStore';
import {
  AuroraColors,
  DarkAuroraColors,
  LightAuroraColors,
  ThemeMode,
} from './colors';
import { Shadows } from './shadows';
import { Radius, Spacing } from './spacing';
import { FontFamilies, Typography } from './typography';

export interface AuroraTheme {
  mode: ThemeMode;
  isDark: boolean;
  colors: AuroraColors;
  typography: typeof Typography;
  fonts: typeof FontFamilies;
  spacing: typeof Spacing;
  radius: typeof Radius;
  shadows: typeof Shadows;
}

export const getAuroraTheme = (mode: ThemeMode): AuroraTheme => ({
  mode,
  isDark: mode === 'dark',
  colors: mode === 'dark' ? DarkAuroraColors : LightAuroraColors,
  typography: Typography,
  fonts: FontFamilies,
  spacing: Spacing,
  radius: Radius,
  shadows: Shadows,
});

export function useAuroraTheme(): AuroraTheme {
  const mode = useThemeStore((state) => state.mode);
  return useMemo(() => getAuroraTheme(mode), [mode]);
}

export { DarkAuroraColors, LightAuroraColors } from './colors';
export type { AuroraColors, ThemeMode } from './colors';
export { Shadows } from './shadows';
export { Radius, Spacing } from './spacing';
export { FontFamilies, Typography } from './typography';
