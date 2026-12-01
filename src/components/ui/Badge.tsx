import React, { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAuroraTheme } from '@/theme';

interface BadgeProps {
  count: number;
  pulse?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({ count, pulse = true }) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!pulse || count <= 0) {
      scale.value = 1;
      return;
    }
    scale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
  }, [count, pulse, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  if (count <= 0) return null;

  return (
    <Animated.View style={animatedStyle}>
      <LinearGradient
        colors={colors.accent.gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.pill,
          {
            borderRadius: radius.full,
            paddingHorizontal: spacing.sm - 1,
          },
        ]}
      >
        <Text
          style={[
            typography.micro,
            { color: colors.text.onAccent, fontWeight: '700' },
          ]}
        >
          {count > 99 ? '99+' : count}
        </Text>
      </LinearGradient>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  pill: {
    minWidth: 22,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
