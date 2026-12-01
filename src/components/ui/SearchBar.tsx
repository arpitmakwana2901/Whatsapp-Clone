import React, { useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { Search, X } from 'lucide-react-native';
import Animated, {
  useAnimatedStyle,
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

  const animatedContainer = useAnimatedStyle(() => ({
    transform: [
      {
        scaleX: withSpring(focused ? 1.01 : 1, {
          damping: 18,
          stiffness: 260,
        }),
      },
    ],
    borderColor: withTiming(
      focused ? colors.accent.primary : colors.border.subtle,
      { duration: 180 },
    ),
  }));

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: isDark
            ? 'rgba(255, 255, 255, 0.045)'
            : 'rgba(15, 23, 42, 0.04)',
          borderRadius: radius.full,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.sm + 1,
          gap: spacing.sm,
        },
        focused ? shadows.glow : undefined,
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
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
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
