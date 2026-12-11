import React, { useState } from 'react';
import {
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useAuroraTheme } from '@/theme';

interface AppInputProps extends TextInputProps {
  label?: string;
  helperText?: string;
  errorText?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Reusable clean form input with label, icons, focus border, and helper/error text.
 */
export const AppInput: React.FC<AppInputProps> = ({
  label,
  helperText,
  errorText,
  leftIcon,
  rightElement,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = errorText
    ? colors.status.error
    : focused
    ? colors.accent.primary
    : colors.border.subtle;

  return (
    <View style={containerStyle}>
      {label ? (
        <Text
          style={[
            typography.caption,
            {
              color: colors.text.primary,
              fontWeight: '600',
              marginBottom: spacing.xs + 2,
            },
          ]}
        >
          {label}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputContainer,
          {
            backgroundColor: colors.bg.tertiary,
            borderColor,
            borderRadius: radius.md,
            paddingHorizontal: spacing.md,
            gap: spacing.sm,
          },
        ]}
      >
        {leftIcon}
        <TextInput
          placeholderTextColor={colors.text.muted}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            typography.body,
            styles.input,
            { color: colors.text.primary },
            style,
          ]}
          {...rest}
        />
        {rightElement}
      </View>

      {errorText ? (
        <Text
          style={[
            typography.micro,
            { color: colors.status.error, marginTop: spacing.xs },
          ]}
        >
          {errorText}
        </Text>
      ) : helperText ? (
        <Text
          style={[
            typography.micro,
            { color: colors.text.muted, marginTop: spacing.xs },
          ]}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
  },
});
