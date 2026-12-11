import React from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { useAuroraTheme } from '@/theme';

interface LoadingStateProps {
  message?: string;
  size?: 'small' | 'large';
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable centered loading indicator with optional caption.
 */
export const LoadingState: React.FC<LoadingStateProps> = ({
  message,
  size = 'large',
  style,
}) => {
  const { colors, spacing, typography } = useAuroraTheme();

  return (
    <View style={[styles.container, { gap: spacing.sm }, style]}>
      <ActivityIndicator size={size} color={colors.accent.primary} />
      {message ? (
        <Text style={[typography.caption, { color: colors.text.secondary }]}>
          {message}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
  },
});
