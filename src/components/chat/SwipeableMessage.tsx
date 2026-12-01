import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Reply } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAuroraTheme } from '@/theme';

interface SwipeableMessageProps {
  enabled?: boolean;
  onSwipeReply: () => void;
  children: React.ReactNode;
}

const REPLY_TRIGGER_DISTANCE = 52;
const MAX_SWIPE_DISTANCE = 72;

export const SwipeableMessage: React.FC<SwipeableMessageProps> = ({
  enabled = true,
  onSwipeReply,
  children,
}) => {
  const { colors, radius } = useAuroraTheme();
  const translateX = useSharedValue(0);
  const triggered = useSharedValue(false);

  const triggerHaptic = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const panGesture = Gesture.Pan()
    .enabled(enabled)
    .activeOffsetX([14, 999])
    .failOffsetY([-12, 12])
    .onUpdate((event) => {
      const clampedX = Math.max(
        0,
        Math.min(MAX_SWIPE_DISTANCE, event.translationX),
      );
      translateX.value = clampedX;

      if (clampedX >= REPLY_TRIGGER_DISTANCE && !triggered.value) {
        triggered.value = true;
        runOnJS(triggerHaptic)();
      } else if (clampedX < REPLY_TRIGGER_DISTANCE && triggered.value) {
        triggered.value = false;
      }
    })
    .onEnd(() => {
      if (triggered.value) {
        runOnJS(onSwipeReply)();
      }
      translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
      triggered.value = false;
    })
    .onFinalize(() => {
      translateX.value = withSpring(0, { damping: 20, stiffness: 220 });
      triggered.value = false;
    });

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));

  const iconStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, translateX.value / REPLY_TRIGGER_DISTANCE);
    return {
      opacity: progress,
      transform: [{ scale: 0.6 + progress * 0.4 }],
    };
  });

  return (
    <View style={styles.wrapper}>
      <Animated.View style={[styles.replyIconContainer, iconStyle]}>
        <LinearGradient
          colors={colors.accent.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.replyIconCircle, { borderRadius: radius.full }]}
        >
          <Reply size={16} color={colors.text.onAccent} />
        </LinearGradient>
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={animatedStyle}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
};

export default SwipeableMessage;

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    width: '100%',
  },
  replyIconContainer: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  replyIconCircle: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
