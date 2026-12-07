import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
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
  const { colors, isDark, radius, shadows, spacing } = useAuroraTheme();

  return (
    <View
      style={[
        styles.card,
        Platform.OS === 'web'
          ? ({ backdropFilter: 'blur(20px)' } as Record<string, unknown>)
          : undefined,
        {
          backgroundColor: elevated
            ? isDark
              ? 'rgba(16, 18, 26, 0.9)'
              : 'rgba(255, 255, 255, 0.96)'
            : colors.bg.glass,
          borderColor: elevated ? colors.border.medium : colors.border.subtle,
          borderRadius: radius.xl - 2,
          padding: padding ?? spacing.lg,
        },
        shadows.card,
        style,
      ]}
    >
      <LinearGradient
        pointerEvents="none"
        colors={
          isDark
            ? ['rgba(255, 255, 255, 0.14)', 'rgba(255, 255, 255, 0)']
            : ['rgba(255, 255, 255, 0.9)', 'rgba(255, 255, 255, 0)']
        }
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topSpecEdge}
      />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  topSpecEdge: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    height: 1,
  },
});
