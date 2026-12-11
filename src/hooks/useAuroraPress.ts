import { useCallback } from 'react';
import {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const SPRING_CONFIG = {
  damping: 17,
  stiffness: 340,
  mass: 0.65,
};

export function useAuroraPress(targetScale = 0.97, targetOpacity = 0.9) {
  const pressed = useSharedValue(0);

  const onPressIn = useCallback(() => {
    pressed.set(1);
  }, [pressed]);

  const onPressOut = useCallback(() => {
    pressed.set(0);
  }, [pressed]);

  const animatedStyle = useAnimatedStyle(() => {
    const isPressed = pressed.value === 1;
    return {
      transform: [
        { scale: withSpring(isPressed ? targetScale : 1, SPRING_CONFIG) },
      ],
      opacity: withSpring(isPressed ? targetOpacity : 1, SPRING_CONFIG),
    };
  });

  return {
    animatedStyle,
    onPressIn,
    onPressOut,
  };
}
