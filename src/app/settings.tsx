import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Bell,
  ChevronRight,
  Database,
  HelpCircle,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Shield,
  Sun,
  User as UserIcon,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { useAuth } from '@/context/AuthContext';
import { updateUserProfile } from '@/services/userService';
import { useChatStore } from '@/store/useChatStore';
import { useThemeStore } from '@/store/useThemeStore';
import { useToastStore } from '@/store/useToastStore';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { ToggleSwitch } from '@/components/ui/ToggleSwitch';
import { UserProfileSection } from '@/components/profile/UserProfileSection';
import { logUserActivity } from '@/utils/activityLogger';

interface SettingRowProps {
  icon: React.ReactNode;
  label: string;
  subtitle?: string;
  onPress: () => void;
  rightElement?: React.ReactNode;
  isLast?: boolean;
}

const SettingRow: React.FC<SettingRowProps> = ({
  icon,
  label,
  subtitle,
  onPress,
  rightElement,
  isLast = false,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const { animatedStyle, onPressIn, onPressOut } = useAuroraPress(0.98, 0.9);

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.settingRow,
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
            styles.rowIconCircle,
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

        <View style={styles.rowTextCol}>
          <Text style={[typography.bodySemiBold, { color: colors.text.primary }]}>
            {label}
          </Text>
          {subtitle ? (
            <Text
              style={[
                typography.caption,
                { color: colors.text.muted, marginTop: 1 },
              ]}
              numberOfLines={1}
            >
              {subtitle}
            </Text>
          ) : null}
        </View>

        {rightElement ?? <ChevronRight size={17} color={colors.icon.muted} />}
      </Pressable>
    </Animated.View>
  );
};

export default function SettingsScreen() {
  const router = useRouter();
  const { user, token, logout, updateUserInSession, refreshUser } = useAuth();
  const { mode, toggleTheme } = useThemeStore();
  const showToast = useToastStore((s) => s.showToast);
  const {
    displayNameOverride,
    notificationsEnabled,
    readReceiptsEnabled,
    showOnlineStatus,
    setNotificationsEnabled,
    toggleReadReceipts,
    toggleOnlineStatus,
  } = useUserStore();
  const { archivedIds, hiddenIds, resetArchivedAndHidden } = useChatStore();
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const insets = useSafeAreaInsets();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [infoSheet, setInfoSheet] = useState<{
    title: string;
    description: string;
  } | null>(null);

  const activeName =
    user?.fullName ||
    user?.name ||
    displayNameOverride.trim() ||
    'Aurora User';
  const activeShowLastSeen =
    user?.showLastSeen !== undefined ? user.showLastSeen : showOnlineStatus;
  const activeShowReadReceipts =
    user?.showReadReceipts !== undefined
      ? user.showReadReceipts
      : readReceiptsEnabled;
  const activeNotificationsEnabled =
    user?.notificationsEnabled !== undefined
      ? user.notificationsEnabled
      : notificationsEnabled;

  useEffect(() => {
    logUserActivity('NAV', 'User opened Settings tab');
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (token) {
        refreshUser();
      }
    }, [refreshUser, token]),
  );

  const handleTogglePrivacyLastSeen = async () => {
    const prevVal = activeShowLastSeen;
    const nextVal = !prevVal;
    toggleOnlineStatus();
    await updateUserInSession({ showLastSeen: nextVal });
    const res = await updateUserProfile({ showLastSeen: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
      showToast({
        title: nextVal ? 'Last seen visible' : 'Last seen hidden',
        variant: 'success',
      });
    } else {
      toggleOnlineStatus();
      await updateUserInSession({ showLastSeen: prevVal });
      showToast({
        title: 'Privacy update failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleTogglePrivacyReadReceipts = async () => {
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
        title: 'Notification setting failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const logoutPress = useAuroraPress(0.97, 0.88);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
    logUserActivity('INTERACTION', 'User clicked Logout in Settings');
    try {
      await logout();
      showToast({
        title: 'Logged out successfully',
        subtitle: 'You have been signed out safely.',
        variant: 'success',
      });
      router.replace('/register' as any);
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, 10) + 84,
          gap: spacing.lg,
        }}
      >
        <View style={styles.headerRow}>
          <View style={styles.headerTitleRow}>
            <Text
              style={[
                typography.display,
                {
                  color: colors.text.primary,
                  fontSize: 32,
                  lineHeight: 38,
                  fontWeight: '700',
                  letterSpacing: -0.6,
                },
              ]}
            >
              Settings
            </Text>
          </View>
        </View>

        {/* Hero User Profile Card */}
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
          APPEARANCE
        </Text>

        {/* Clean Dark / Light Mode Toggle */}
        <Animated.View entering={FadeInDown.duration(240).delay(50)}>
          <GlassCard padding={0}>
            <SettingRow
              icon={
                mode === 'dark' ? (
                  <Moon size={18} color={colors.icon.primary} />
                ) : (
                  <Sun size={18} color={colors.icon.accent} />
                )
              }
              label="Dark Mode"
              subtitle={mode === 'dark' ? 'Dark Charcoal' : 'Clean Light'}
              onPress={toggleTheme}
              rightElement={
                <ToggleSwitch value={mode === 'dark'} onToggle={toggleTheme} />
              }
              isLast
            />
          </GlassCard>
        </Animated.View>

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
          PRIVACY & PREFERENCES
        </Text>

        {/* Grouped Preferences */}
        <Animated.View entering={FadeInDown.duration(240).delay(100)}>
          <GlassCard padding={0}>
            <SettingRow
              icon={<UserIcon size={18} color={colors.icon.accent} />}
              label="Account Details"
              subtitle={
                user?.email
                  ? 'View User ID, phone number & email'
                  : 'View User ID & phone number'
              }
              onPress={() => router.push('/profile' as any)}
            />
            <SettingRow
              icon={<KeyRound size={18} color={colors.icon.accentSecondary} />}
              label="Session & Security"
              subtitle={user?.mobileNumber || user?.email || 'Identity & active session'}
              onPress={() =>
                setInfoSheet({
                  title: 'Account Identity',
                  description: `Signed in as ${activeName} (${user?.mobileNumber || user?.email || 'Verified TAVRA user'}). Your real-time Socket.IO session is secured with JWT authentication.`,
                })
              }
            />
            <SettingRow
              icon={<Shield size={18} color={colors.icon.accentSecondary} />}
              label="Last Seen & Online"
              subtitle={
                activeShowLastSeen
                  ? 'Contacts can see your online & last seen'
                  : 'Last seen & online status hidden'
              }
              onPress={handleTogglePrivacyLastSeen}
              rightElement={
                <ToggleSwitch
                  value={activeShowLastSeen}
                  onToggle={handleTogglePrivacyLastSeen}
                />
              }
            />
            <SettingRow
              icon={<Bell size={18} color={colors.icon.accent} />}
              label="Notifications"
              subtitle={
                activeNotificationsEnabled ? 'Alerts & haptics on' : 'Muted'
              }
              onPress={handleToggleNotifications}
              rightElement={
                <ToggleSwitch
                  value={activeNotificationsEnabled}
                  onToggle={handleToggleNotifications}
                />
              }
            />
            <SettingRow
              icon={<MessageSquare size={18} color={colors.icon.accentSecondary} />}
              label="Read Receipts"
              subtitle={
                activeShowReadReceipts
                  ? 'Send blue ticks when reading messages'
                  : 'Read receipts turned off'
              }
              onPress={handleTogglePrivacyReadReceipts}
              rightElement={
                <ToggleSwitch
                  value={activeShowReadReceipts}
                  onToggle={handleTogglePrivacyReadReceipts}
                />
              }
            />
            <SettingRow
              icon={<Database size={18} color={colors.icon.accent} />}
              label="Storage & Archived"
              subtitle={
                archivedIds.length + hiddenIds.length > 0
                  ? `${archivedIds.length} archived, ${hiddenIds.length} hidden — tap to restore`
                  : 'All conversations visible'
              }
              onPress={() => {
                if (archivedIds.length + hiddenIds.length > 0) {
                  resetArchivedAndHidden();
                  setInfoSheet({
                    title: 'Chats Restored',
                    description:
                      'All archived and locally hidden conversations have been restored to your main Chats list.',
                  });
                } else {
                  setInfoSheet({
                    title: 'Storage Usage',
                    description:
                      'Media previews and local UI preferences are cached efficiently in AsyncStorage.',
                  });
                }
              }}
            />
            <SettingRow
              icon={<HelpCircle size={18} color={colors.icon.accentSecondary} />}
              label="Help"
              subtitle="Gestures & shortcuts"
              onPress={() =>
                setInfoSheet({
                  title: 'TAVRA Help & Shortcuts',
                  description:
                    'Swipe left on any chat to Archive or Delete. Swipe right on a message to Reply, or long-press a bubble to React, Copy, Forward, or Delete.',
                })
              }
              isLast
            />
          </GlassCard>
        </Animated.View>

        {/* Logout Button */}
        <Animated.View
          entering={FadeInDown.duration(240).delay(140)}
          style={logoutPress.animatedStyle}
        >
          <Pressable
            onPress={handleLogout}
            disabled={isLoggingOut}
            onPressIn={logoutPress.onPressIn}
            onPressOut={logoutPress.onPressOut}
            style={[
              styles.logoutBtn,
              {
                backgroundColor: colors.bg.secondary,
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: colors.border.subtle,
                borderRadius: 12,
                paddingVertical: spacing.md + 3,
                gap: spacing.sm,
                opacity: isLoggingOut ? 0.65 : 1,
              },
            ]}
          >
            {isLoggingOut ? (
              <ActivityIndicator size="small" color={colors.status.error} />
            ) : (
              <LogOut size={18} color={colors.status.error} />
            )}
            <Text
              style={[
                typography.bodySemiBold,
                { color: colors.status.error },
              ]}
            >
              {isLoggingOut ? 'Logging out...' : 'Log Out'}
            </Text>
          </Pressable>
        </Animated.View>

        {/* Brand Signature Footer */}
        <View style={[styles.brandFooter, { paddingTop: spacing.xs }]}>
          <Text style={[typography.micro, { color: colors.text.muted }]}>
            from
          </Text>
          <Text
            style={[
              typography.caption,
              {
                color: colors.accent.primary,
                fontWeight: '700',
                letterSpacing: 1.2,
              },
            ]}
          >
            TAVRA
          </Text>
        </View>
      </ScrollView>

      {/* Info Modal */}
      <Modal
        visible={Boolean(infoSheet)}
        transparent
        animationType="fade"
        onRequestClose={() => setInfoSheet(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setInfoSheet(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.medium,
                borderRadius: radius.xl,
                padding: spacing.xl,
                gap: spacing.md,
              },
            ]}
          >
            <Text style={[typography.h2, { color: colors.text.primary }]}>
              {infoSheet?.title}
            </Text>
            <Text style={[typography.body, { color: colors.text.secondary }]}>
              {infoSheet?.description}
            </Text>
            <GradientButton
              label="Got it"
              compact
              onPress={() => setInfoSheet(null)}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitleRow: {
    gap: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  statusPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowIconCircle: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextCol: {
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandFooter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    borderWidth: 1,
  },
});
