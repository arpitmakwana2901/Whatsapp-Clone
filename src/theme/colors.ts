export type ThemeMode = 'dark' | 'light';

export interface AuroraColors {
  bg: {
    primary: string;
    secondary: string;
    tertiary: string;
    glass: string;
    glassStrong: string;
    elevated: string;
  };
  accent: {
    primary: string;
    primarySoft: string;
    secondary: string;
    secondarySoft: string;
    gradient: readonly [string, string];
    sentGradient: readonly [string, string];
    ringGradient: readonly [string, string, string];
    glow: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
    onAccent: string;
    onSent: string;
  };
  border: {
    subtle: string;
    medium: string;
    glow: string;
  };
  status: {
    success: string;
    successSoft: string;
    error: string;
    errorSoft: string;
    warning: string;
    warningSoft: string;
  };
}

export const DarkAuroraColors: AuroraColors = {
  bg: {
    primary: '#000000',
    secondary: '#0B0D12',
    tertiary: '#141821',
    glass: 'rgba(14, 16, 22, 0.82)',
    glassStrong: 'rgba(10, 12, 17, 0.96)',
    elevated: '#1A1F2B',
  },
  accent: {
    primary: '#6C5CE7',
    primarySoft: 'rgba(108, 92, 231, 0.16)',
    secondary: '#00D9C0',
    secondarySoft: 'rgba(0, 217, 192, 0.14)',
    gradient: ['#6C5CE7', '#00D9C0'] as const,
    sentGradient: ['#6C5CE7', '#3B82F6'] as const,
    ringGradient: ['#6C5CE7', '#8B7EFF', '#00D9C0'] as const,
    glow: 'rgba(108, 92, 231, 0.32)',
  },
  text: {
    primary: '#F8FAFC',
    secondary: '#94A3B8',
    muted: '#64748B',
    onAccent: '#FFFFFF',
    onSent: '#FFFFFF',
  },
  border: {
    subtle: 'rgba(255, 255, 255, 0.08)',
    medium: 'rgba(255, 255, 255, 0.14)',
    glow: 'rgba(108, 92, 231, 0.48)',
  },
  status: {
    success: '#22C55E',
    successSoft: 'rgba(34, 197, 94, 0.14)',
    error: '#EF4444',
    errorSoft: 'rgba(239, 68, 68, 0.14)',
    warning: '#F59E0B',
    warningSoft: 'rgba(245, 158, 11, 0.14)',
  },
};

export const LightAuroraColors: AuroraColors = {
  bg: {
    primary: '#F4F7FC',
    secondary: '#FFFFFF',
    tertiary: '#EBF0F8',
    glass: 'rgba(255, 255, 255, 0.88)',
    glassStrong: 'rgba(255, 255, 255, 0.97)',
    elevated: '#E2E8F4',
  },
  accent: {
    primary: '#6C5CE7',
    primarySoft: 'rgba(108, 92, 231, 0.11)',
    secondary: '#00B8A3',
    secondarySoft: 'rgba(0, 184, 163, 0.12)',
    gradient: ['#6C5CE7', '#00D9C0'] as const,
    sentGradient: ['#6C5CE7', '#3B82F6'] as const,
    ringGradient: ['#6C5CE7', '#8B7EFF', '#00D9C0'] as const,
    glow: 'rgba(108, 92, 231, 0.2)',
  },
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#64748B',
    onAccent: '#FFFFFF',
    onSent: '#FFFFFF',
  },
  border: {
    subtle: 'rgba(15, 23, 42, 0.07)',
    medium: 'rgba(15, 23, 42, 0.13)',
    glow: 'rgba(108, 92, 231, 0.36)',
  },
  status: {
    success: '#16A34A',
    successSoft: 'rgba(22, 163, 74, 0.12)',
    error: '#DC2626',
    errorSoft: 'rgba(220, 38, 38, 0.1)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.12)',
  },
};
