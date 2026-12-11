import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuroraTheme } from '@/theme';

interface AuroraBackgroundProps {
  subtle?: boolean;
  variant?: 'default' | 'chat';
}

/**
 * Clean minimal canvas background matching the active Light or Dark theme.
 */
export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({
  variant = 'default',
}) => {
  const { colors } = useAuroraTheme();
  const backgroundColor =
    variant === 'chat' ? colors.bg.chatCanvas : colors.bg.primary;

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor }]}
      pointerEvents="none"
    />
  );
};
