import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { useAuroraTheme } from '@/theme';

interface GlassCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
  padding?: number;
}

/**
 * Apple iOS grouped inset surface card with clean 12px corners and hairline border.
 */
export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  style,
  elevated = false,
  padding,
}) => {
  const { colors, isDark, spacing } = useAuroraTheme();

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.bg.secondary,
          borderColor: isDark
            ? colors.border.subtle
            : elevated
              ? colors.border.medium
              : colors.border.subtle,
          borderRadius: 12,
          padding: padding ?? spacing.lg,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
};

export const SurfaceCard = GlassCard;

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
