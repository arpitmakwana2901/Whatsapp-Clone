import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useAuroraTheme } from '@/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  padding?: number;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  style,
  elevated = false,
  padding,
}) => {
  const { colors, radius, shadows, spacing } = useAuroraTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.bg.tertiary : colors.bg.glass,
          borderColor: colors.border.subtle,
          borderRadius: radius.lg,
          padding: padding ?? spacing.lg,
        },
        shadows.card,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
  },
});
