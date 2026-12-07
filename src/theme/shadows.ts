import { ViewStyle } from 'react-native';

export const Shadows: Record<'soft' | 'card' | 'glow' | 'aquaGlow', ViewStyle> = {
  soft: {
    shadowColor: '#04070F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 5,
  },
  card: {
    shadowColor: '#04070F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 6,
  },
  glow: {
    shadowColor: '#6C5CE7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.34,
    shadowRadius: 14,
    elevation: 8,
  },
  aquaGlow: {
    shadowColor: '#00D9C0',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 6,
  },
};
