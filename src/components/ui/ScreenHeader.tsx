import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useAuroraTheme } from '@/theme';

interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  showDivider?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable minimal top header bar with optional left/right slots and hairline divider.
 */
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  subtitle,
  leftSlot,
  rightSlot,
  showDivider = true,
  style,
}) => {
  const { colors, spacing, typography } = useAuroraTheme();

  return (
    <View
      style={[
        styles.header,
        {
          backgroundColor: colors.bg.secondary,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.md,
          borderBottomWidth: showDivider ? StyleSheet.hairlineWidth : 0,
          borderBottomColor: colors.border.subtle,
          gap: spacing.md,
        },
        style,
      ]}
    >
      {leftSlot}
      <View style={styles.titleCol}>
        <Text
          style={[typography.h1, { color: colors.text.primary }]}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={[
              typography.micro,
              { color: colors.text.secondary, marginTop: 1 },
            ]}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleCol: {
    flex: 1,
  },
});
