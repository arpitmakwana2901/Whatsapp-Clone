export type ThemeMode = 'dark' | 'light';

export interface AuroraColors {
  bg: {
    primary: string;
    secondary: string;
    tertiary: string;
    glass: string;
    glassStrong: string;
    elevated: string;
    chatCanvas: string;
  };
  accent: {
    primary: string;
    primarySoft: string;
    secondary: string;
    secondarySoft: string;
    bright: string;
    brightSoft: string;
    gradient: readonly [string, string];
    sentGradient: readonly [string, string];
    ringGradient: readonly [string, string, string];
    glow: string;
  };
  bubble: {
    sent: string;
    sentBorder: string;
    sentText: string;
    sentMeta: string;
    sentReplyBg: string;
    received: string;
    receivedBorder: string;
    receivedText: string;
    receivedMeta: string;
    receivedReplyBg: string;
  };
  tick: {
    default: string;
    read: string;
  };
  text: {
    primary: string;
    secondary: string;
    muted: string;
    onAccent: string;
    onSent: string;
  };
  icon: {
    primary: string;
    secondary: string;
    muted: string;
    accent: string;
    accentSecondary: string;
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

export const LightAuroraColors: AuroraColors = {
  bg: {
    primary: '#FFFFFF',
    secondary: '#FFFFFF',
    tertiary: '#F2F2F7',
    glass: 'rgba(255, 255, 255, 0.94)',
    glassStrong: '#FFFFFF',
    elevated: '#E5E5EA',
    chatCanvas: '#EFEAE2',
  },
  accent: {
    primary: '#1DAB61',
    primarySoft: 'rgba(29, 171, 97, 0.13)',
    secondary: '#128C7E',
    secondarySoft: 'rgba(18, 140, 126, 0.12)',
    bright: '#25D366',
    brightSoft: 'rgba(37, 211, 102, 0.15)',
    gradient: ['#1DAB61', '#128C7E'] as const,
    sentGradient: ['#D9FDD3', '#D9FDD3'] as const,
    ringGradient: ['#25D366', '#1DAB61', '#128C7E'] as const,
    glow: 'rgba(29, 171, 97, 0.16)',
  },
  bubble: {
    sent: '#D9FDD3',
    sentBorder: '#C5EEBF',
    sentText: '#111B21',
    sentMeta: '#587069',
    sentReplyBg: 'rgba(29, 171, 97, 0.08)',
    received: '#FFFFFF',
    receivedBorder: '#E5E5EA',
    receivedText: '#111B21',
    receivedMeta: '#8E8E93',
    receivedReplyBg: '#F2F2F7',
  },
  tick: {
    default: '#8E8E93',
    read: '#34B7F1',
  },
  text: {
    primary: '#111B21',
    secondary: '#6D6D72',
    muted: '#8E8E93',
    onAccent: '#FFFFFF',
    onSent: '#111B21',
  },
  icon: {
    primary: '#111B21',
    secondary: '#8E8E93',
    muted: '#8E8E93',
    accent: '#1DAB61',
    accentSecondary: '#128C7E',
  },
  border: {
    subtle: '#E5E5EA',
    medium: '#D1D1D6',
    glow: 'rgba(29, 171, 97, 0.28)',
  },
  status: {
    success: '#1DAB61',
    successSoft: 'rgba(29, 171, 97, 0.14)',
    error: '#FF3B30',
    errorSoft: 'rgba(255, 59, 48, 0.12)',
    warning: '#FF9500',
    warningSoft: 'rgba(255, 149, 0, 0.14)',
  },
};

export const DarkAuroraColors: AuroraColors = {
  bg: {
    primary: '#000000',
    secondary: '#1C1C1E',
    tertiary: '#2C2C2E',
    glass: 'rgba(28, 28, 30, 0.94)',
    glassStrong: '#1C1C1E',
    elevated: '#2C2C2E',
    chatCanvas: '#0B141A',
  },
  accent: {
    primary: '#25D366',
    primarySoft: 'rgba(37, 211, 102, 0.16)',
    secondary: '#25D366',
    secondarySoft: 'rgba(37, 211, 102, 0.14)',
    bright: '#25D366',
    brightSoft: 'rgba(37, 211, 102, 0.16)',
    gradient: ['#1DAB61', '#25D366'] as const,
    sentGradient: ['#005C4B', '#005C4B'] as const,
    ringGradient: ['#25D366', '#1DAB61', '#128C7E'] as const,
    glow: 'rgba(37, 211, 102, 0.22)',
  },
  bubble: {
    sent: '#005C4B',
    sentBorder: '#056A57',
    sentText: '#FFFFFF',
    sentMeta: '#A6C8BF',
    sentReplyBg: 'rgba(0, 0, 0, 0.22)',
    received: '#1F2C34',
    receivedBorder: '#2C2C2E',
    receivedText: '#FFFFFF',
    receivedMeta: '#8E8E93',
    receivedReplyBg: '#162127',
  },
  tick: {
    default: '#9BBDB5',
    read: '#53BDEB',
  },
  text: {
    primary: '#FFFFFF',
    secondary: '#8E8E93',
    muted: '#8E8E93',
    onAccent: '#FFFFFF',
    onSent: '#FFFFFF',
  },
  icon: {
    primary: '#FFFFFF',
    secondary: '#FFFFFF',
    muted: '#FFFFFF',
    accent: '#FFFFFF',
    accentSecondary: '#FFFFFF',
  },
  border: {
    subtle: '#2C2C2E',
    medium: '#3A3A3C',
    glow: 'rgba(37, 211, 102, 0.32)',
  },
  status: {
    success: '#25D366',
    successSoft: 'rgba(37, 211, 102, 0.15)',
    error: '#FF453A',
    errorSoft: 'rgba(255, 69, 58, 0.15)',
    warning: '#FF9F0A',
    warningSoft: 'rgba(255, 159, 10, 0.15)',
  },
};
