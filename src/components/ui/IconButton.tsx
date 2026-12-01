import React from 'react';
import { Pressable, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';

interface IconButtonProps {
  icon: React.ReactNode;
  onPress: () => void;
  size?: number;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  variant?: 'glass' | 'solid' | 'ghost';
  disabled?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon,
  onPress,
  size = 38,
  accessibilityLabel,
  style,
  variant = 'glass',
  disabled = false,
}) => {
  const { colors, isDark, radius } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress(0.92, 0.85);

  const backgroundColor =
    variant === 'glass'
      ? isDark
        ? 'rgba(255, 255, 255, 0.06)'
        : 'rgba(15, 23, 42, 0.05)'
      : variant === 'solid'
      ? colors.bg.secondary
      : 'transparent';

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.button,
          {
            width: size,
            height: size,
            borderRadius: radius.full,
            backgroundColor,
          },
          disabled && styles.disabled,
        ]}
      >
        {icon}
      </Pressable>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
});
