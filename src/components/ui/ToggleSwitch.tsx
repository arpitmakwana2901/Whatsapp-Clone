import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAuroraTheme } from '@/theme';

interface ToggleSwitchProps {
  value: boolean;
  onToggle: () => void;
  accessibilityLabel?: string;
}

/**
 * Minimal animated switch using the app's emerald active state and smooth spring thumb.
 */
export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  value,
  onToggle,
  accessibilityLabel,
}) => {
  const { colors, radius } = useAuroraTheme();
  const knobX = useSharedValue(value ? 22 : 2);

  useEffect(() => {
    knobX.set(withSpring(value ? 22 : 2, { damping: 16, stiffness: 260 }));
  }, [knobX, value]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.value }],
  }));

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onToggle();
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={accessibilityLabel}
      style={[
        styles.track,
        {
          borderRadius: radius.full,
          borderColor: value ? colors.accent.bright : colors.border.medium,
          backgroundColor: value ? colors.accent.bright : colors.bg.tertiary,
        },
      ]}
    >
      <Animated.View style={[styles.knobWrap, knobStyle]}>
        <Animated.View
          style={[
            styles.knob,
            {
              borderRadius: radius.full,
              backgroundColor: value ? '#FFFFFF' : colors.text.muted,
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  track: {
    width: 48,
    height: 28,
    borderWidth: 1,
    justifyContent: 'center',
  },
  knobWrap: {
    width: 22,
    height: 22,
  },
  knob: {
    width: 22,
    height: 22,
  },
});
