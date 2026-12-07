// src/app/profile.tsx
// Dedicated Profile-only screen opened when tapping the header profile avatar.

import React, { useCallback, useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { ArrowLeft, AtSign, Mail, Phone } from 'lucide-react-native';

import { UserProfileSection } from '@/components/profile/UserProfileSection';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { useAuth } from '@/context/AuthContext';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

interface ProfileDetailRowProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  isLast?: boolean;
}

const ProfileDetailRow: React.FC<ProfileDetailRowProps> = ({
  icon,
  label,
  value,
  isLast = false,
}) => {
  const { colors, isDark, radius, spacing, typography } = useAuroraTheme();

  return (
    <View
      style={[
        styles.detailRow,
        {
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md + 2,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: colors.border.subtle,
          gap: spacing.md,
        },
      ]}
    >
      <View
        style={[
          styles.detailIconCircle,
          {
            borderRadius: radius.md,
            backgroundColor: colors.accent.primarySoft,
            borderWidth: 1,
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.06)'
              : 'rgba(108, 92, 231, 0.12)',
          },
        ]}
      >
        {icon}
      </View>
      <View style={styles.detailTextCol}>
        <Text style={[typography.micro, { color: colors.text.muted }]}>
          {label}
        </Text>
        <Text
          style={[typography.bodySemiBold, { color: colors.text.primary, marginTop: 2 }]}
          numberOfLines={1}
        >
          {value}
        </Text>
      </View>
    </View>
  );
};

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token, refreshUser } = useAuth();
  const { phoneDisplay } = useUserStore();
  const { colors, spacing, typography } = useAuroraTheme();

  useEffect(() => {
    logUserActivity('NAV', 'User opened Profile screen');
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (token) {
        refreshUser();
      }
    }, [refreshUser, token]),
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      {/* Clean Profile Header */}
      <View
        style={[
          styles.headerBar,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.sm + 2,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border.subtle,
            gap: spacing.md,
          },
        ]}
      >
        <IconButton
          icon={<ArrowLeft size={20} color={colors.text.primary} />}
          onPress={handleBack}
          accessibilityLabel="Back to chats"
        />
        <View style={styles.headerTextCol}>
          <Text style={[typography.h1, { color: colors.text.primary }]}>
            Profile
          </Text>
          <Text style={[typography.micro, { color: colors.text.muted }]}>
            Your photo, name & contact info
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.lg) + 24,
          gap: spacing.lg,
        }}
      >
        <UserProfileSection />

        <Text
          style={[
            typography.micro,
            {
              color: colors.text.muted,
              letterSpacing: 1.4,
              fontWeight: '700',
              marginBottom: -spacing.sm,
              marginLeft: spacing.xs,
            },
          ]}
        >
          ACCOUNT DETAILS
        </Text>

        <Animated.View entering={FadeInDown.duration(240).delay(60)}>
          <GlassCard padding={0}>
            <ProfileDetailRow
              icon={<AtSign size={18} color={colors.accent.primary} />}
              label="User ID"
              value={user?.userId ? `@${user.userId}` : '@tavra'}
            />
            <ProfileDetailRow
              icon={<Phone size={18} color={colors.accent.secondary} />}
              label="Mobile Number"
              value={user?.mobileNumber || phoneDisplay || 'Not set'}
            />
            <ProfileDetailRow
              icon={<Mail size={18} color={colors.accent.primary} />}
              label="Email"
              value={user?.email || 'Not available'}
              isLast
            />
          </GlassCard>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailIconCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTextCol: {
    flex: 1,
  },
});
