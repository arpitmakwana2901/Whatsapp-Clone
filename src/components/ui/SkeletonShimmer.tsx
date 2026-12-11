import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useAuroraTheme } from '@/theme';

interface SkeletonShimmerProps {
  rows?: number;
}

export const SkeletonShimmer: React.FC<SkeletonShimmerProps> = ({
  rows = 6,
}) => {
  const { colors, radius, spacing, isDark } = useAuroraTheme();
  const translateX = useSharedValue(-220);

  useEffect(() => {
    translateX.value = withRepeat(
      withTiming(340, { duration: 1300, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
  }, [translateX]);

  const shimmerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const shimmerColors: readonly [string, string, string] = isDark
    ? ['transparent', 'rgba(255,255,255,0.06)', 'transparent']
    : ['transparent', 'rgba(7,94,84,0.06)', 'transparent'];

  return (
    <View style={{ paddingHorizontal: spacing.lg, gap: spacing.sm + 2 }}>
      {Array.from({ length: rows }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.row,
            {
              backgroundColor: colors.bg.secondary,
              borderColor: colors.border.subtle,
              borderRadius: radius.lg,
              padding: spacing.md,
              gap: spacing.md,
            },
          ]}
        >
          <View
            style={[
              styles.avatar,
              {
                backgroundColor: colors.bg.tertiary,
                borderRadius: radius.full,
              },
            ]}
          />
          <View style={[styles.lines, { gap: spacing.sm }]}>
            <View
              style={[
                styles.lineLong,
                { backgroundColor: colors.bg.tertiary, borderRadius: radius.sm },
              ]}
            />
            <View
              style={[
                styles.lineShort,
                { backgroundColor: colors.bg.tertiary, borderRadius: radius.sm },
              ]}
            />
          </View>
          <Animated.View
            style={[StyleSheet.absoluteFill, shimmerStyle]}
            pointerEvents="none"
          >
            <LinearGradient
              colors={shimmerColors}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.shimmerSweep}
            />
          </Animated.View>
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  avatar: {
    width: 52,
    height: 52,
  },
  lines: {
    flex: 1,
  },
  lineLong: {
    height: 14,
    width: '58%',
  },
  lineShort: {
    height: 12,
    width: '84%',
  },
  shimmerSweep: {
    width: 180,
    height: '100%',
  },
});
