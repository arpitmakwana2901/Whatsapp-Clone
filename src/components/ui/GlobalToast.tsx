import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';

export const GlobalToast: React.FC = () => {
  const { visible, title, subtitle, variant, toastKey } = useToastStore();
  const { colors, isDark, radius, shadows, spacing, typography } =
    useAuroraTheme();
  const insets = useSafeAreaInsets();

  if (!visible || !title) return null;

  const accentColor =
    variant === 'success'
      ? colors.status.success
      : variant === 'error'
      ? colors.status.error
      : colors.accent.secondary;

  const badgeBg =
    variant === 'success'
      ? colors.status.successSoft
      : variant === 'error'
      ? colors.status.errorSoft
      : colors.accent.secondarySoft;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrapper,
        {
          top: Math.max(insets.top, spacing.md) + spacing.xs,
          paddingHorizontal: spacing.lg,
        },
      ]}
    >
      <Animated.View
        key={toastKey}
        entering={FadeInUp.springify().damping(18).stiffness(240)}
        exiting={FadeOutUp.duration(220)}
        style={[
          styles.pill,
          shadows.soft,
          Platform.OS === 'web'
            ? ({ backdropFilter: 'blur(20px)' } as Record<string, unknown>)
            : undefined,
          {
            backgroundColor: colors.bg.glassStrong,
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.16)'
              : 'rgba(15, 23, 42, 0.1)',
            borderRadius: radius.xl,
            paddingHorizontal: spacing.md + 2,
            paddingVertical: spacing.sm + 3,
            gap: spacing.md,
          },
        ]}
      >
        <View
          style={[
            styles.iconCircle,
            { backgroundColor: badgeBg, borderRadius: radius.full },
          ]}
        >
          {variant === 'success' ? (
            <CheckCircle2 size={18} color={accentColor} />
          ) : variant === 'error' ? (
            <AlertCircle size={18} color={accentColor} />
          ) : (
            <Info size={18} color={accentColor} />
          )}
        </View>

        <View style={styles.textCol}>
          <Text
            style={[
              typography.bodySemiBold,
              { color: colors.text.primary, fontSize: 14 },
            ]}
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
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  pill: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  iconCircle: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
});
