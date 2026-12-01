import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';

interface GradientButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  loadingLabel?: string;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  compact?: boolean;
  colorsOverride?: readonly [string, string];
}

export const GradientButton: React.FC<GradientButtonProps> = ({
  label,
  onPress,
  disabled = false,
  loading = false,
  loadingLabel,
  icon,
  style,
  textStyle,
  compact = false,
  colorsOverride,
}) => {
  const { colors, radius, spacing, shadows, typography } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress();

  const isDisabled = disabled || loading;

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.pressable,
          { borderRadius: compact ? radius.full : radius.md },
          !isDisabled && shadows.glow,
          isDisabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <LinearGradient
          colors={colorsOverride ?? colors.accent.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.gradient,
            {
              borderRadius: compact ? radius.full : radius.md,
              paddingVertical: compact ? spacing.sm : spacing.md + 2,
              paddingHorizontal: compact ? spacing.lg : spacing.xl,
            },
          ]}
        >
          {loading ? (
            <View style={[styles.row, { gap: spacing.sm }]}>
              <ActivityIndicator size="small" color={colors.text.onAccent} />
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.text.onAccent },
                  textStyle,
                ]}
              >
                {loadingLabel || label}
              </Text>
            </View>
          ) : (
            <View style={[styles.row, { gap: spacing.sm }]}>
              {icon}
              <Text
                style={[
                  compact ? typography.caption : typography.bodySemiBold,
                  { color: colors.text.onAccent, fontWeight: '600' },
                  textStyle,
                ]}
              >
                {label}
              </Text>
            </View>
          )}
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  pressable: {
    overflow: 'hidden',
  },
  gradient: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.92,
  },
});
