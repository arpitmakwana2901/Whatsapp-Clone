import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useAuroraTheme } from '@/theme';

interface TypingDotProps {
  delayMs: number;
  color: string;
}

const TypingDot: React.FC<TypingDotProps> = ({ delayMs, color }) => {
  const translateY = useSharedValue(0);

  useEffect(() => {
    translateY.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(-4, { duration: 280, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 280, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [delayMs, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View
      style={[styles.dot, { backgroundColor: color }, animStyle]}
    />
  );
};

interface TypingIndicatorProps {
  contactName?: string;
}

export const TypingIndicator: React.FC<TypingIndicatorProps> = ({
  contactName,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();

  return (
    <View
      style={[
        styles.container,
        {
          marginHorizontal: spacing.lg,
          marginBottom: spacing.xs,
          backgroundColor: colors.bg.glassStrong,
          borderColor: colors.border.subtle,
          borderRadius: radius.full,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs + 2,
          gap: spacing.sm,
        },
      ]}
    >
      <View style={[styles.dotsRow, { gap: spacing.xs }]}>
        <TypingDot delayMs={0} color={colors.accent.secondary} />
        <TypingDot delayMs={140} color={colors.accent.primary} />
        <TypingDot delayMs={280} color={colors.accent.secondary} />
      </View>
      <Text style={[typography.micro, { color: colors.text.secondary }]}>
        {contactName ? `${contactName} is typing` : 'typing'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 14,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
