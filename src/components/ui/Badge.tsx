import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAuroraTheme } from '@/theme';

interface BadgeProps {
  count: number;
  pulse?: boolean;
  size?: 'sm' | 'md';
}

export const Badge: React.FC<BadgeProps> = ({ count, size = 'md' }) => {
  const { colors, radius, typography } = useAuroraTheme();

  if (count <= 0) return null;

  const isSmall = size === 'sm';

  return (
    <View
      style={[
        styles.pill,
        {
          minWidth: isSmall ? 18 : 21,
          height: isSmall ? 18 : 21,
          paddingHorizontal: isSmall ? 5 : 6,
          backgroundColor: colors.accent.bright,
          borderRadius: radius.full,
        },
      ]}
    >
      <Text
        style={[
          typography.micro,
          {
            color: colors.text.onAccent,
            fontWeight: '700',
            fontSize: isSmall ? 10 : 11,
            lineHeight: isSmall ? 12 : 14,
          },
        ]}
      >
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
