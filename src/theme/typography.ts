import { TextStyle } from 'react-native';

export const FontFamilies = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export const Typography: Record<
  'display' | 'h1' | 'h2' | 'h3' | 'body' | 'bodySemiBold' | 'caption' | 'micro',
  TextStyle
> = {
  display: {
    fontFamily: FontFamilies.bold,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  h1: {
    fontFamily: FontFamilies.bold,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  h2: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  h3: {
    fontFamily: FontFamilies.semiBold,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    letterSpacing: -0.1,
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
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  micro: {
    fontFamily: FontFamilies.medium,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
  },
};
