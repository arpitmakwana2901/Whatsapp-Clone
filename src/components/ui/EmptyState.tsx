import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useAuroraTheme } from '@/theme';
import { AppButton } from './GradientButton';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable minimal empty state card/view used across lists and search screens.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  style,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();

  return (
    <View
      style={[
        styles.container,
        { paddingHorizontal: spacing.xxl, paddingVertical: spacing.huge },
        style,
      ]}
    >
      <View
        style={[
          styles.iconCircle,
          {
            backgroundColor: colors.accent.primarySoft,
            borderColor: colors.border.subtle,
            borderRadius: radius.full,
            marginBottom: spacing.lg,
          },
        ]}
      >
        {icon}
      </View>

      <Text
        style={[
          typography.h2,
          {
            color: colors.text.primary,
            textAlign: 'center',
            marginBottom: spacing.xs + 2,
          },
        ]}
      >
        {title}
      </Text>

      <Text
        style={[
          typography.body,
          {
            color: colors.text.secondary,
            textAlign: 'center',
            marginBottom: actionLabel ? spacing.xl : 0,
            maxWidth: 300,
          },
        ]}
      >
        {description}
      </Text>

      {actionLabel && onAction ? (
        <AppButton label={actionLabel} compact onPress={onAction} />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
