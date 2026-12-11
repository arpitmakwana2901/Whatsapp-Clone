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
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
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
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const [focused, setFocused] = useState(false);
  const focusProgress = useSharedValue(0);

  const animatedContainer = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      focusProgress.value,
      [0, 1],
      ['transparent', colors.border.medium],
    ),
  }));

  return (
    <Animated.View
      style={[
        styles.container,
        {
          backgroundColor: colors.bg.tertiary,
          borderRadius: 10,
          paddingHorizontal: spacing.md,
          paddingVertical: 7,
          gap: spacing.sm,
        },
        animatedContainer,
        style,
      ]}
    >
      <Search
        size={17}
        color={focused ? colors.icon.accent : colors.icon.muted}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onFocus={() => {
          setFocused(true);
          focusProgress.set(withTiming(1, { duration: 160 }));
        }}
        onBlur={() => {
          setFocused(false);
          focusProgress.set(withTiming(0, { duration: 160 }));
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
          accessibilityLabel="Clear search"
        >
          <X size={12} color={colors.icon.secondary} />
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
