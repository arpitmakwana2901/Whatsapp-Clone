import React, { useState } from 'react';
import {
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Search, X } from 'lucide-react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAuroraTheme } from '@/theme';

interface SearchBarProps {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  style?: StyleProp<ViewStyle>;
  autoFocus?: boolean;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChangeText,
  placeholder = 'Search',
  style,
  autoFocus = false,
}) => {
  const { colors, isDark, radius, shadows, spacing, typography } =
    useAuroraTheme();
  const [focused, setFocused] = useState(false);
  const focusProgress = useSharedValue(0);

  const animatedContainer = useAnimatedStyle(() => ({
    transform: [
      {
        scale: withSpring(focusProgress.value === 1 ? 1.008 : 1, {
          damping: 18,
          stiffness: 280,
        }),
      },
    ],
    borderColor: interpolateColor(
      focusProgress.value,
      [0, 1],
      [colors.border.subtle, colors.accent.primary],
    ),
  }));

  return (
    <Animated.View
      style={[
        styles.container,
        Platform.OS === 'web'
          ? ({ backdropFilter: 'blur(16px)' } as Record<string, unknown>)
          : undefined,
        {
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.055)'
            : 'rgba(255, 255, 255, 0.9)',
          borderRadius: radius.full,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm + 2,
          gap: spacing.sm,
        },
        focused ? shadows.glow : shadows.soft,
        animatedContainer,
        style,
      ]}
    >
      <Search
        size={17}
        color={focused ? colors.accent.secondary : colors.text.muted}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
          focusProgress.set(withTiming(1, { duration: 180 }));
        }}
        onBlur={() => {
          setFocused(false);
          focusProgress.set(withTiming(0, { duration: 180 }));
        }}
        placeholder={placeholder}
        placeholderTextColor={colors.text.muted}
        autoFocus={autoFocus}
        autoCapitalize="none"
        autoCorrect={false}
        style={[
          typography.body,
          styles.input,
          { color: colors.text.primary },
        ]}
      />
      {value.length > 0 ? (
        <Pressable
          onPress={() => onChangeText('')}
          hitSlop={8}
          style={({ pressed }) => [
            styles.clearBtn,
            { backgroundColor: colors.bg.elevated, borderRadius: radius.full },
            pressed && styles.pressed,
          ]}
        >
          <X size={12} color={colors.text.secondary} />
        </Pressable>
      ) : (
        <View style={styles.clearPlaceholder} />
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 1,
  },
  clearBtn: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearPlaceholder: {
    width: 20,
  },
  pressed: {
    opacity: 0.7,
  },
});
