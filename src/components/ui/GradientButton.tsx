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
import Animated from 'react-native-reanimated';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger';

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
  variant?: ButtonVariant;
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
  variant = 'primary',
  colorsOverride,
}) => {
  const { colors, radius, spacing, shadows, typography } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress(0.97, 0.9);

  const isDisabled = disabled || loading;

  const backgroundColor = colorsOverride
    ? colorsOverride[0]
    : variant === 'secondary'
    ? colors.accent.primarySoft
    : variant === 'outline'
    ? 'transparent'
    : variant === 'danger'
    ? colors.status.error
    : colors.accent.primary;

  const borderColor =
    variant === 'outline'
      ? colors.border.medium
      : variant === 'secondary'
      ? 'transparent'
      : 'transparent';

  const labelColor =
    variant === 'secondary'
      ? colors.accent.primary
      : variant === 'outline'
      ? colors.text.primary
      : colors.text.onAccent;

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        style={({ pressed }) => [
          styles.button,
          {
            backgroundColor,
            borderColor,
            borderWidth: variant === 'outline' ? 1 : 0,
            borderRadius: compact ? radius.full : radius.md,
            paddingVertical: compact ? spacing.sm + 1 : spacing.md + 2,
            paddingHorizontal: compact ? spacing.lg : spacing.xl,
          },
          !isDisabled && variant === 'primary' && shadows.soft,
          isDisabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        {loading ? (
          <View style={[styles.row, { gap: spacing.sm }]}>
            <ActivityIndicator size="small" color={labelColor} />
            <Text style={[typography.bodySemiBold, { color: labelColor }, textStyle]}>
              {loadingLabel || label}
            </Text>
          </View>
        ) : (
          <View style={[styles.row, { gap: spacing.sm }]}>
            {icon}
            <Text
              style={[
                compact ? typography.caption : typography.bodySemiBold,
                { color: labelColor, fontWeight: '600' },
                textStyle,
              ]}
            >
              {label}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
};

export const AppButton = GradientButton;

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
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
    opacity: 0.88,
  },
});
