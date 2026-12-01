import { TextStyle } from 'react-native';

export const FontFamilies = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const Typography: Record<
  'display' | 'h1' | 'h2' | 'body' | 'bodySemiBold' | 'caption' | 'micro',
  TextStyle
> = {
  display: {
    fontFamily: FontFamilies.bold,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  h1: {
    fontFamily: FontFamilies.bold,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  h2: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: FontFamilies.regular,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '400',
  },
  bodySemiBold: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 15,
    lineHeight: 21,
    fontWeight: '600',
  },
  caption: {
    fontFamily: FontFamilies.medium,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  micro: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
  },
};
