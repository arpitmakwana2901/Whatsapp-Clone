import { useCallback, useState } from 'react';
import { useAnimatedStyle, withSpring } from 'react-native-reanimated';

const SPRING_CONFIG = {
  damping: 18,
  stiffness: 320,
  mass: 0.7,
};

export function useAuroraPress(targetScale = 0.97, targetOpacity = 0.9) {
  const [pressed, setPressed] = useState(false);

  const onPressIn = useCallback(() => {
    setPressed(true);
  }, []);

  const onPressOut = useCallback(() => {
    setPressed(false);
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: withSpring(pressed ? targetScale : 1, SPRING_CONFIG) },
    ],
    opacity: withSpring(pressed ? targetOpacity : 1, SPRING_CONFIG),
  }));

  return {
    animatedStyle,
    onPressIn,
    onPressOut,
  };
}
