import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated from 'react-native-reanimated';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { ChatFilter } from '@/types/chat';

const FILTERS: readonly ChatFilter[] = [
  'Chats',
  'Unread',
  'Groups',
  'Favourites',
];

interface FilterChipItemProps {
  label: ChatFilter;
  active: boolean;
  onSelect: (filter: ChatFilter) => void;
}

const FilterChipItem: React.FC<FilterChipItemProps> = ({
  label,
  active,
  onSelect,
}) => {
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress(0.95, 0.9);

  return (
    <Animated.View style={[animatedStyle, active ? shadows.glow : undefined]}>
      <Pressable
        onPress={() => onSelect(label)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[styles.chipOuter, { borderRadius: radius.full }]}
      >
        {active ? (
          <LinearGradient
            colors={colors.accent.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.chipInner,
              {
                borderRadius: radius.full,
                paddingHorizontal: spacing.lg,
                paddingVertical: 8,
              },
            ]}
          >
            <Text
              style={[
                typography.caption,
                { color: colors.text.onAccent, fontWeight: '700' },
              ]}
            >
              {label}
            </Text>
          </LinearGradient>
        ) : (
          <Animated.View
            style={[
              styles.chipInner,
              {
                borderRadius: radius.full,
                paddingHorizontal: spacing.lg,
                paddingVertical: 7,
                borderWidth: 1,
                borderColor: colors.border.subtle,
                backgroundColor: isDark
                  ? 'rgba(255, 255, 255, 0.05)'
                  : 'rgba(255, 255, 255, 0.8)',
              },
            ]}
          >
            <Text style={[typography.caption, { color: colors.text.secondary }]}>
              {label}
            </Text>
          </Animated.View>
        )}
      </Pressable>
    </Animated.View>
  );
};

interface FilterChipsProps {
  activeFilter: ChatFilter;
  onSelect: (filter: ChatFilter) => void;
}

export const FilterChips: React.FC<FilterChipsProps> = ({
  activeFilter,
  onSelect,
}) => {
  const { spacing } = useAuroraTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{
        paddingHorizontal: spacing.xl,
        paddingVertical: spacing.xs,
        gap: spacing.sm,
      }}
    >
      {FILTERS.map((filter) => (
        <FilterChipItem
          key={filter}
          label={filter}
          active={activeFilter === filter}
          onSelect={onSelect}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  chipOuter: {
    overflow: 'hidden',
  },
  chipInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
