// src/app/profile.tsx
// Dedicated Profile screen opened when tapping the header profile avatar.

import React, { useCallback, useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import {
  ArrowLeft,
  AtSign,
  Bell,
  CheckCheck,
  ChevronRight,
  Copy,
  Info,
  Mail,
  Moon,
  Phone,
  Settings,
  Shield,
  Sun,
  User as UserIcon,
} from 'lucide-react-native';

import { UserProfileSection } from '@/components/profile/UserProfileSection';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { useAuth } from '@/context/AuthContext';
import { updateUserProfile } from '@/services/userService';
import { useThemeStore } from '@/store/useThemeStore';
import { useToastStore } from '@/store/useToastStore';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

interface ProfileRowProps {
  icon: React.ReactNode;
  label: string;
  value?: string;
  rightSlot?: React.ReactNode;
  onPress?: () => void;
  isLast?: boolean;
}

const ProfileRow: React.FC<ProfileRowProps> = ({
  icon,
  label,
  value,
  rightSlot,
  onPress,
  isLast = false,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();

  const content = (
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
            borderColor: colors.border.subtle,
          },
        ]}
      >
        {icon}
      </View>
      <View style={styles.detailTextCol}>
        <Text style={[typography.micro, { color: colors.text.muted }]}>
          {label}
        </Text>
        {value ? (
          <Text
            style={[
              typography.bodySemiBold,
              { color: colors.text.primary, marginTop: 2 },
            ]}
            numberOfLines={2}
          >
            {value}
          </Text>
        ) : null}
      </View>
      {rightSlot}
    </View>
  );

  if (!onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        { backgroundColor: pressed ? colors.bg.tertiary : 'transparent' },
      ]}
    >
      {content}
    </Pressable>
  );
};

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token, refreshUser, updateUserInSession } = useAuth();
  const { mode, toggleTheme } = useThemeStore();
  const showToast = useToastStore((s) => s.showToast);
  const {
    displayNameOverride,
    bio,
    phoneDisplay,
    notificationsEnabled,
    readReceiptsEnabled,
    showOnlineStatus,
    setNotificationsEnabled,
    toggleReadReceipts,
  } = useUserStore();
  const { colors, radius, spacing, typography } = useAuroraTheme();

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

  const handleCopyValue = async (label: string, textToCopy?: string | null) => {
    if (!textToCopy || textToCopy === 'Not set' || textToCopy === 'Not available') {
      return;
    }
    try {
      await Clipboard.setStringAsync(textToCopy);
      Haptics.selectionAsync().catch(() => {});
      showToast({
        title: `${label} copied`,
        subtitle: textToCopy,
        variant: 'info',
      });
    } catch {
      // Clipboard unsupported
    }
  };

  const activeName =
    user?.fullName ||
    user?.name ||
    displayNameOverride.trim() ||
    'TAVRA User';
  const activePhone = user?.mobileNumber || phoneDisplay || 'Not set';
  const activeAbout = user?.about || bio || 'Hey there! I am using TAVRA.';
  const activeHandle = user?.userId ? `@${user.userId}` : '@tavra';
  const activeEmail = user?.email || '';

  const activeNotificationsEnabled =
    user?.notificationsEnabled !== undefined
      ? user.notificationsEnabled
      : notificationsEnabled;
  const activeShowReadReceipts =
    user?.showReadReceipts !== undefined
      ? user.showReadReceipts
      : readReceiptsEnabled;
  const activeShowLastSeen =
    user?.showLastSeen !== undefined ? user.showLastSeen : showOnlineStatus;

  const handleToggleNotifications = async () => {
    const prevVal = activeNotificationsEnabled;
    const nextVal = !prevVal;
    setNotificationsEnabled(nextVal);
    await updateUserInSession({ notificationsEnabled: nextVal });
    const res = await updateUserProfile({ notificationsEnabled: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
    } else {
      setNotificationsEnabled(prevVal);
      await updateUserInSession({ notificationsEnabled: prevVal });
      showToast({
        title: 'Notification update failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleToggleReadReceipts = async () => {
    const prevVal = activeShowReadReceipts;
    const nextVal = !prevVal;
    toggleReadReceipts();
    await updateUserInSession({ showReadReceipts: nextVal });
    const res = await updateUserProfile({ showReadReceipts: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
      showToast({
        title: nextVal ? 'Read receipts enabled' : 'Read receipts turned off',
        variant: 'success',
      });
    } else {
      toggleReadReceipts();
      await updateUserInSession({ showReadReceipts: prevVal });
      showToast({
        title: 'Privacy update failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >

      <ScreenHeader
        title="Profile"
        subtitle="Personal info & preferences"
        leftSlot={
          <IconButton
            icon={<ArrowLeft size={20} color={colors.icon.primary} />}
            onPress={handleBack}
            accessibilityLabel="Back to chats"
          />
        }
        rightSlot={
          <IconButton
            icon={<Settings size={18} color={colors.icon.accent} />}
            variant="tint"
            size={38}
            onPress={() => router.push('/settings' as any)}
            accessibilityLabel="Open full settings"
          />
        }
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.lg) + 28,
          gap: spacing.lg,
        }}
      >
        {/* Hero Profile Avatar, Name, Phone & About */}
        <UserProfileSection />

        <Text
          style={[
            typography.micro,
            styles.sectionLabel,
            { color: colors.text.secondary, marginLeft: spacing.xs },
          ]}
        >
          PERSONAL INFORMATION
        </Text>

        <Animated.View entering={FadeInDown.duration(220).delay(50)}>
          <GlassCard padding={0}>
            <ProfileRow
              icon={<UserIcon size={18} color={colors.icon.accent} />}
              label="Display Name"
              value={activeName}
            />
            <ProfileRow
              icon={<Phone size={18} color={colors.icon.accentSecondary} />}
              label="Phone Number"
              value={activePhone}
              onPress={() => handleCopyValue('Phone number', activePhone)}
              rightSlot={
                activePhone !== 'Not set' ? (
                  <Copy size={15} color={colors.icon.muted} />
                ) : null
              }
            />
            <ProfileRow
              icon={<Info size={18} color={colors.icon.accent} />}
              label="About"
              value={activeAbout}
              isLast={!activeEmail}
            />
            {activeEmail ? (
              <>
                <ProfileRow
                  icon={<AtSign size={18} color={colors.icon.accentSecondary} />}
                  label="User ID"
                  value={activeHandle}
                  onPress={() => handleCopyValue('User ID', activeHandle)}
                  rightSlot={<Copy size={15} color={colors.icon.muted} />}
                />
                <ProfileRow
                  icon={<Mail size={18} color={colors.icon.accent} />}
                  label="Email Address"
                  value={activeEmail}
                  onPress={() => handleCopyValue('Email', activeEmail)}
                  rightSlot={<Copy size={15} color={colors.icon.muted} />}
                  isLast
                />
              </>
            ) : null}
          </GlassCard>
        </Animated.View>

        <Text
          style={[
            typography.micro,
            styles.sectionLabel,
            { color: colors.text.secondary, marginLeft: spacing.xs },
          ]}
        >
          SETTINGS & PREFERENCES
        </Text>

        <Animated.View entering={FadeInDown.duration(220).delay(100)}>
          <GlassCard padding={0}>
            <ProfileRow
              icon={
                mode === 'dark' ? (
                  <Moon size={18} color={colors.icon.primary} />
                ) : (
                  <Sun size={18} color={colors.icon.accent} />
                )
              }
              label="Appearance"
              value={mode === 'dark' ? 'Dark Charcoal Mode' : 'Clean Light Mode'}
              onPress={toggleTheme}
              rightSlot={
                <ToggleSwitch
                  value={mode === 'dark'}
                  onToggle={toggleTheme}
                  accessibilityLabel="Toggle dark mode"
                />
              }
            />

            <ProfileRow
              icon={<Bell size={18} color={colors.icon.accentSecondary} />}
              label="Notifications"
              value={
                activeNotificationsEnabled
                  ? 'Alerts & haptics enabled'
                  : 'Muted'
              }
              onPress={handleToggleNotifications}
              rightSlot={
                <ToggleSwitch
                  value={activeNotificationsEnabled}
                  onToggle={handleToggleNotifications}
                  accessibilityLabel="Toggle notifications"
                />
              }
            />

            <ProfileRow
              icon={<CheckCheck size={18} color={colors.icon.accent} />}
              label="Read Receipts"
              value={
                activeShowReadReceipts
                  ? 'Blue ticks enabled'
                  : 'Read receipts hidden'
              }
              onPress={handleToggleReadReceipts}
              rightSlot={
                <ToggleSwitch
                  value={activeShowReadReceipts}
                  onToggle={handleToggleReadReceipts}
                  accessibilityLabel="Toggle read receipts"
                />
              }
            />

            <ProfileRow
              icon={<Shield size={18} color={colors.icon.accentSecondary} />}
              label="Privacy, Storage & Account"
              value={`Last seen ${activeShowLastSeen ? 'visible' : 'hidden'} • Open full settings`}
              onPress={() => router.push('/settings' as any)}
              rightSlot={<ChevronRight size={18} color={colors.icon.muted} />}
              isLast
            />
          </GlassCard>
        </Animated.View>

        <View
          style={[
            styles.footerNote,
            {
              backgroundColor: colors.bg.secondary,
              borderColor: colors.border.subtle,
              borderRadius: radius.lg,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 2,
            },
          ]}
        >
          <Text
            style={[
              typography.micro,
              { color: colors.text.muted, textAlign: 'center' },
            ]}
          >
            Signed in as {activeHandle} • Changes sync automatically across devices
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  sectionLabel: {
    letterSpacing: 1.3,
    fontWeight: '700',
    marginBottom: -8,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailIconCircle: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTextCol: {
    flex: 1,
  },
  footerNote: {
    borderWidth: StyleSheet.hairlineWidth,
  },
});
