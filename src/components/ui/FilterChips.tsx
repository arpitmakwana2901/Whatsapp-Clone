import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import Animated from 'react-native-reanimated';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { ChatFilter } from '@/types/chat';

const FILTERS: readonly { key: ChatFilter; label: string }[] = [
  { key: 'Chats', label: 'All' },
  { key: 'Unread', label: 'Unread' },
  { key: 'Groups', label: 'Groups' },
  { key: 'Favourites', label: 'Favourites' },
];

interface FilterChipItemProps {
  filterKey: ChatFilter;
  label: string;
  active: boolean;
  onSelect: (filter: ChatFilter) => void;
}

const FilterChipItem: React.FC<FilterChipItemProps> = ({
  filterKey,
  label,
  active,
  onSelect,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress(0.95, 0.9);

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={() => onSelect(filterKey)}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.chip,
          {
            borderRadius: radius.full,
            paddingHorizontal: spacing.md + 2,
            paddingVertical: 6,
            backgroundColor: active
              ? colors.accent.primarySoft
              : colors.bg.tertiary,
          },
        ]}
      >
        <Text
          style={[
            typography.caption,
            {
              color: active ? colors.accent.primary : colors.text.secondary,
              fontWeight: active ? '600' : '500',
            },
          ]}
        >
          {label}
        </Text>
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
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.xs,
        gap: spacing.sm,
      }}
    >
      {FILTERS.map((filter) => (
        <FilterChipItem
          key={filter.key}
          filterKey={filter.key}
          label={filter.label}
          active={activeFilter === filter.key}
          onSelect={onSelect}
        />
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  chip: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
