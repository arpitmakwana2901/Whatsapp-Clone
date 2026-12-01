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
    primary: '#090D16',
    secondary: '#111726',
    tertiary: '#182034',
    glass: 'rgba(17, 23, 38, 0.78)',
    glassStrong: 'rgba(20, 27, 45, 0.94)',
    elevated: '#1E2840',
  },
  accent: {
    primary: '#6C5CE7',
    primarySoft: 'rgba(108, 92, 231, 0.14)',
    secondary: '#00D9C0',
    secondarySoft: 'rgba(0, 217, 192, 0.14)',
    gradient: ['#6C5CE7', '#00D9C0'] as const,
    sentGradient: ['#6C5CE7', '#3B82F6'] as const,
    ringGradient: ['#6C5CE7', '#8B7EFF', '#00D9C0'] as const,
    glow: 'rgba(108, 92, 231, 0.28)',
  },
  text: {
    primary: '#F8FAFC',
    secondary: '#94A3B8',
    muted: '#64748B',
    onAccent: '#FFFFFF',
    onSent: '#FFFFFF',
  },
  border: {
    subtle: 'rgba(255, 255, 255, 0.06)',
    medium: 'rgba(255, 255, 255, 0.12)',
    glow: 'rgba(108, 92, 231, 0.45)',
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
    primary: '#F6F8FC',
    secondary: '#FFFFFF',
    tertiary: '#EDF1F9',
    glass: 'rgba(255, 255, 255, 0.86)',
    glassStrong: 'rgba(255, 255, 255, 0.96)',
    elevated: '#E2E8F4',
  },
  accent: {
    primary: '#6C5CE7',
    primarySoft: 'rgba(108, 92, 231, 0.1)',
    secondary: '#00B8A3',
    secondarySoft: 'rgba(0, 184, 163, 0.12)',
    gradient: ['#6C5CE7', '#00D9C0'] as const,
    sentGradient: ['#6C5CE7', '#3B82F6'] as const,
    ringGradient: ['#6C5CE7', '#8B7EFF', '#00D9C0'] as const,
    glow: 'rgba(108, 92, 231, 0.18)',
  },
  text: {
    primary: '#0F172A',
    secondary: '#475569',
    muted: '#64748B',
    onAccent: '#FFFFFF',
    onSent: '#FFFFFF',
  },
  border: {
    subtle: 'rgba(15, 23, 42, 0.06)',
    medium: 'rgba(15, 23, 42, 0.12)',
    glow: 'rgba(108, 92, 231, 0.35)',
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
