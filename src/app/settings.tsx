import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import {
  Bell,
  Camera,
  ChevronRight,
  Database,
  HelpCircle,
  Images,
  KeyRound,
  LogOut,
  MessageSquare,
  Moon,
  Shield,
  Sun,
  Trash2,
  X,
} from 'lucide-react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

import { useAuth } from '@/context/AuthContext';
import { updateUserProfile } from '@/services/userService';
import { useChatStore } from '@/store/useChatStore';
import { useThemeStore } from '@/store/useThemeStore';
import { useToastStore } from '@/store/useToastStore';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { logUserActivity } from '@/utils/activityLogger';

interface AuroraSwitchProps {
  value: boolean;
  onToggle: () => void;
}

const AuroraSwitch: React.FC<AuroraSwitchProps> = ({ value, onToggle }) => {
  const { colors, radius } = useAuroraTheme();
  const knobX = useSharedValue(value ? 22 : 2);

  useEffect(() => {
    knobX.value = withSpring(value ? 22 : 2, { damping: 16, stiffness: 260 });
  }, [knobX, value]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.value }],
  }));

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onToggle();
      }}
      style={[
        styles.switchTrack,
        {
          borderRadius: radius.full,
          borderColor: value ? colors.accent.primary : colors.border.medium,
          backgroundColor: value ? colors.accent.primarySoft : colors.bg.tertiary,
        },
      ]}
    >
      <Animated.View style={[styles.switchKnobWrap, knobStyle]}>
        <LinearGradient
          colors={
            value
              ? colors.accent.gradient
              : [colors.text.muted, colors.text.muted]
          }
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.switchKnob, { borderRadius: radius.full }]}
        />
      </Animated.View>
    </Pressable>
  );
};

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

        {rightElement ?? <ChevronRight size={17} color={colors.text.muted} />}
      </Pressable>
    </Animated.View>
  );
};

interface PickedAvatar {
  uri: string;
  name: string;
  mimeType: string;
  webFile?: any;
}

export default function SettingsScreen() {
  const router = useRouter();
  const { user, token, logout, updateUserInSession, refreshUser } = useAuth();
  const { mode, toggleTheme } = useThemeStore();
  const showToast = useToastStore((s) => s.showToast);
  const {
    displayNameOverride,
    bio,
    phoneDisplay,
    notificationsEnabled,
    readReceiptsEnabled,
    showOnlineStatus,
    updateProfile,
    setNotificationsEnabled,
    toggleReadReceipts,
    toggleOnlineStatus,
  } = useUserStore();
  const { archivedIds, hiddenIds, resetArchivedAndHidden } = useChatStore();
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const insets = useSafeAreaInsets();

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);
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
  const activeAbout = user?.about || bio;
  const activeAvatarUrl = user?.avatarUrl || null;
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

  const [draftName, setDraftName] = useState(activeName);
  const [draftBio, setDraftBio] = useState(activeAbout);
  const [draftPhone, setDraftPhone] = useState(phoneDisplay);
  const [draftAvatar, setDraftAvatar] = useState<PickedAvatar | null>(null);
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState(false);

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

  const openEditProfile = () => {
    setDraftName(activeName);
    setDraftBio(activeAbout);
    setDraftPhone(phoneDisplay);
    setDraftAvatar(null);
    setRemoveAvatarFlag(false);
    setEditModalVisible(true);
  };

  const pickAvatarAsset = async (
    source: 'camera' | 'gallery',
  ): Promise<PickedAvatar | null> => {
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Camera Permission',
            'Please allow camera access to take a profile photo.',
          );
          return null;
        }
        const res = await ImagePicker.launchCameraAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
        if (!res.canceled && res.assets?.[0]) {
          const asset = res.assets[0];
          return {
            uri: asset.uri,
            name: asset.fileName || `avatar-${Date.now()}.jpg`,
            mimeType: asset.mimeType || 'image/jpeg',
            webFile: (asset as any).file,
          };
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert(
            'Photos Permission',
            'Please allow photo library access to pick a profile photo.',
          );
          return null;
        }
        const res = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
        if (!res.canceled && res.assets?.[0]) {
          const asset = res.assets[0];
          return {
            uri: asset.uri,
            name: asset.fileName || `avatar-${Date.now()}.jpg`,
            mimeType: asset.mimeType || 'image/jpeg',
            webFile: (asset as any).file,
          };
        }
      }
    } catch (err: any) {
      showToast({
        title: 'Photo picker error',
        subtitle: err?.message || 'Unable to select image',
        variant: 'error',
      });
    }
    return null;
  };

  const handleQuickAvatarAction = async (
    action: 'camera' | 'gallery' | 'remove',
  ) => {
    const wasSheetOpen = photoSheetVisible;
    setPhotoSheetVisible(false);
    if (action === 'remove') {
      setIsUploadingPhoto(true);
      const res = await updateUserProfile({ avatarUrl: null }, token);
      setIsUploadingPhoto(false);
      if (res.success && res.user) {
        await updateUserInSession(res.user);
        showToast({ title: 'Profile photo removed', variant: 'success' });
      } else {
        showToast({
          title: 'Failed to remove photo',
          subtitle: res.message,
          variant: 'error',
        });
      }
      return;
    }

    if (wasSheetOpen) {
      // Allow the photo action sheet Modal to finish dismissing before launching the native picker
      await new Promise((resolve) => setTimeout(resolve, 180));
    }

    const picked = await pickAvatarAsset(action);
    if (!picked) return;

    if (editModalVisible) {
      setDraftAvatar(picked);
      setRemoveAvatarFlag(false);
      return;
    }

    setIsUploadingPhoto(true);
    const res = await updateUserProfile({ avatarFile: picked }, token);
    setIsUploadingPhoto(false);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      showToast({ title: 'Profile photo updated', variant: 'success' });
    } else {
      showToast({
        title: 'Photo upload failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleSaveProfile = async () => {
    const trimmedName = draftName.trim();
    if (trimmedName.length < 2) {
      showToast({
        title: 'Invalid display name',
        subtitle: 'Display name must be at least 2 characters.',
        variant: 'error',
      });
      return;
    }

    setIsSavingProfile(true);
    const trimmedBio = draftBio.trim();
    const res = await updateUserProfile(
      {
        fullName: trimmedName,
        about: trimmedBio,
        avatarFile: draftAvatar || undefined,
        avatarUrl: removeAvatarFlag ? null : undefined,
      },
      token,
    );
    setIsSavingProfile(false);

    if (res.success && res.user) {
      await updateUserInSession(res.user);
      updateProfile({
        displayNameOverride: res.user.fullName,
        bio: res.user.about || trimmedBio,
        phoneDisplay: draftPhone.trim() || phoneDisplay,
      });
      setEditModalVisible(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {},
      );
      showToast({ title: 'Profile updated', variant: 'success' });
    } else {
      showToast({
        title: 'Could not save profile',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleTogglePrivacyLastSeen = async () => {
    const nextVal = !activeShowLastSeen;
    toggleOnlineStatus();
    await updateUserInSession({ showLastSeen: nextVal });
    const res = await updateUserProfile({ showLastSeen: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
    } else {
      showToast({
        title: 'Privacy update failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleTogglePrivacyReadReceipts = async () => {
    const nextVal = !activeShowReadReceipts;
    toggleReadReceipts();
    await updateUserInSession({ showReadReceipts: nextVal });
    const res = await updateUserProfile({ showReadReceipts: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
    } else {
      showToast({
        title: 'Privacy update failed',
        subtitle: res.message,
        variant: 'error',
      });
    }
  };

  const handleToggleNotifications = async () => {
    const nextVal = !activeNotificationsEnabled;
    setNotificationsEnabled(nextVal);
    await updateUserInSession({ notificationsEnabled: nextVal });
    const res = await updateUserProfile({ notificationsEnabled: nextVal }, token);
    if (res.success && res.user) {
      await updateUserInSession(res.user);
    } else {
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
      router.replace('/login' as any);
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.md,
          paddingBottom: Math.max(insets.bottom, spacing.md) + 100,
          gap: spacing.lg,
        }}
      >
        <Text style={[typography.display, { color: colors.text.primary }]}>
          Settings
        </Text>

        {/* Minimal Centered Profile Card */}
        <Animated.View entering={FadeInDown.duration(220)}>
          <GlassCard padding={spacing.xl}>
            <View style={styles.profileCenter}>
              <Pressable
                onPress={() => setPhotoSheetVisible(true)}
                style={styles.avatarTouchWrap}
                accessibilityLabel="Change profile photo"
              >
                <Avatar
                  name={activeName}
                  avatarUrl={activeAvatarUrl}
                  size={84}
                  isOnline
                  hasUnreadRing
                />
                <LinearGradient
                  colors={colors.accent.gradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[
                    styles.avatarCameraBadge,
                    {
                      borderColor: colors.bg.secondary,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  {isUploadingPhoto ? (
                    <ActivityIndicator size="small" color={colors.text.onAccent} />
                  ) : (
                    <Camera size={14} color={colors.text.onAccent} />
                  )}
                </LinearGradient>
              </Pressable>
              <Text
                style={[
                  typography.h2,
                  { color: colors.text.primary, marginTop: spacing.md },
                ]}
                numberOfLines={1}
              >
                {activeName}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.accent.secondary, marginTop: 2 },
                ]}
                numberOfLines={1}
              >
                {user?.userId ? `@${user.userId}` : user?.email || '@tavra'} •{' '}
                {phoneDisplay}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.text.secondary,
                    textAlign: 'center',
                    marginTop: spacing.sm,
                    marginBottom: spacing.lg,
                  },
                ]}
              >
                {activeAbout}
              </Text>
              <GradientButton
                label="Edit Profile"
                compact
                onPress={openEditProfile}
              />
            </View>
          </GlassCard>
        </Animated.View>

        {/* Clean Dark / Light Mode Toggle */}
        <Animated.View entering={FadeInDown.duration(240).delay(50)}>
          <GlassCard padding={0}>
            <SettingRow
              icon={
                mode === 'dark' ? (
                  <Moon size={18} color={colors.accent.primary} />
                ) : (
                  <Sun size={18} color={colors.accent.primary} />
                )
              }
              label="Dark Mode"
              subtitle={mode === 'dark' ? 'Aurora Night' : 'Aurora Light'}
              onPress={toggleTheme}
              rightElement={
                <AuroraSwitch value={mode === 'dark'} onToggle={toggleTheme} />
              }
              isLast
            />
          </GlassCard>
        </Animated.View>

        {/* Grouped Preferences */}
        <Animated.View entering={FadeInDown.duration(240).delay(100)}>
          <GlassCard padding={0}>
            <SettingRow
              icon={<KeyRound size={18} color={colors.accent.primary} />}
              label="Account"
              subtitle={user?.email || 'Identity & active session'}
              onPress={() =>
                setInfoSheet({
                  title: 'Account Identity',
                  description: `Signed in as ${activeName} (${user?.email || 'Verified TAVRA user'}). Your real-time Socket.IO session is secured with JWT authentication.`,
                })
              }
            />
            <SettingRow
              icon={<Shield size={18} color={colors.accent.secondary} />}
              label="Last Seen & Online"
              subtitle={
                activeShowLastSeen
                  ? 'Contacts can see your online & last seen'
                  : 'Last seen & online status hidden'
              }
              onPress={handleTogglePrivacyLastSeen}
              rightElement={
                <AuroraSwitch
                  value={activeShowLastSeen}
                  onToggle={handleTogglePrivacyLastSeen}
                />
              }
            />
            <SettingRow
              icon={<Bell size={18} color={colors.accent.primary} />}
              label="Notifications"
              subtitle={
                activeNotificationsEnabled ? 'Alerts & haptics on' : 'Muted'
              }
              onPress={handleToggleNotifications}
              rightElement={
                <AuroraSwitch
                  value={activeNotificationsEnabled}
                  onToggle={handleToggleNotifications}
                />
              }
            />
            <SettingRow
              icon={<MessageSquare size={18} color={colors.accent.secondary} />}
              label="Read Receipts"
              subtitle={
                activeShowReadReceipts
                  ? 'Send blue ticks when reading messages'
                  : 'Read receipts turned off'
              }
              onPress={handleTogglePrivacyReadReceipts}
              rightElement={
                <AuroraSwitch
                  value={activeShowReadReceipts}
                  onToggle={handleTogglePrivacyReadReceipts}
                />
              }
            />
            <SettingRow
              icon={<Database size={18} color={colors.accent.primary} />}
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
              icon={<HelpCircle size={18} color={colors.accent.secondary} />}
              label="Help"
              subtitle="Gestures & shortcuts"
              onPress={() =>
                setInfoSheet({
                  title: 'TAVRA Aurora Tips',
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
                backgroundColor: colors.status.errorSoft,
                borderRadius: radius.lg,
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
      </ScrollView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setEditModalVisible(false)}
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
            <View style={styles.modalHeader}>
              <Text style={[typography.h2, { color: colors.text.primary }]}>
                Edit Profile
              </Text>
              <IconButton
                icon={<X size={18} color={colors.text.secondary} />}
                size={34}
                onPress={() => setEditModalVisible(false)}
              />
            </View>

            <View style={styles.modalAvatarSection}>
              <Avatar
                name={draftName || activeName}
                avatarUrl={
                  removeAvatarFlag
                    ? null
                    : draftAvatar?.uri || activeAvatarUrl
                }
                size={76}
              />
              <View style={[styles.modalPhotoActions, { gap: spacing.sm }]}>
                <Pressable
                  onPress={() => handleQuickAvatarAction('gallery')}
                  style={[
                    styles.photoActionPill,
                    {
                      backgroundColor: colors.accent.primarySoft,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 2,
                      gap: 6,
                    },
                  ]}
                >
                  <Images size={14} color={colors.accent.primary} />
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.accent.primary, fontWeight: '700' },
                    ]}
                  >
                    Gallery
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleQuickAvatarAction('camera')}
                  style={[
                    styles.photoActionPill,
                    {
                      backgroundColor: colors.bg.tertiary,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 2,
                      gap: 6,
                    },
                  ]}
                >
                  <Camera size={14} color={colors.text.primary} />
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.text.primary, fontWeight: '700' },
                    ]}
                  >
                    Camera
                  </Text>
                </Pressable>

                {(activeAvatarUrl || draftAvatar) && !removeAvatarFlag ? (
                  <Pressable
                    onPress={() => {
                      setDraftAvatar(null);
                      setRemoveAvatarFlag(true);
                    }}
                    style={[
                      styles.photoActionPill,
                      {
                        backgroundColor: colors.status.errorSoft,
                        borderRadius: radius.full,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.xs + 2,
                        gap: 6,
                      },
                    ]}
                  >
                    <Trash2 size={14} color={colors.status.error} />
                    <Text
                      style={[
                        typography.micro,
                        { color: colors.status.error, fontWeight: '700' },
                      ]}
                    >
                      Remove
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.text.secondary }]}>
                Display Name
              </Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder="Your name"
                placeholderTextColor={colors.text.muted}
                maxLength={80}
                style={[
                  typography.body,
                  styles.modalInput,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.subtle,
                    color: colors.text.primary,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.md,
                  },
                ]}
              />
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.text.secondary }]}>
                About / Status
              </Text>
              <TextInput
                value={draftBio}
                onChangeText={setDraftBio}
                placeholder="Hey there! I am using TAVRA."
                placeholderTextColor={colors.text.muted}
                maxLength={200}
                style={[
                  typography.body,
                  styles.modalInput,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.subtle,
                    color: colors.text.primary,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.md,
                  },
                ]}
              />
            </View>

            <View style={{ gap: spacing.xs }}>
              <Text style={[typography.caption, { color: colors.text.secondary }]}>
                Phone (local display)
              </Text>
              <TextInput
                value={draftPhone}
                onChangeText={setDraftPhone}
                placeholder="+1 (415) 000-0000"
                placeholderTextColor={colors.text.muted}
                style={[
                  typography.body,
                  styles.modalInput,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.subtle,
                    color: colors.text.primary,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.md,
                  },
                ]}
              />
            </View>

            <GradientButton
              label={isSavingProfile ? 'Saving...' : 'Save Changes'}
              loading={isSavingProfile}
              onPress={handleSaveProfile}
              style={{ marginTop: spacing.sm }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Profile Photo Action Sheet Modal */}
      <Modal
        visible={photoSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoSheetVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPhotoSheetVisible(false)}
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
                gap: spacing.sm,
              },
            ]}
          >
            <Text style={[typography.h2, { color: colors.text.primary, marginBottom: spacing.xs }]}>
              Profile Photo
            </Text>

            <Pressable
              onPress={() => handleQuickAvatarAction('camera')}
              style={[
                styles.photoSheetRow,
                { backgroundColor: colors.bg.tertiary, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
              ]}
            >
              <Camera size={19} color={colors.accent.primary} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                Take Photo
              </Text>
            </Pressable>

            <Pressable
              onPress={() => handleQuickAvatarAction('gallery')}
              style={[
                styles.photoSheetRow,
                { backgroundColor: colors.bg.tertiary, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
              ]}
            >
              <Images size={19} color={colors.accent.secondary} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                Choose from Gallery
              </Text>
            </Pressable>

            {activeAvatarUrl ? (
              <Pressable
                onPress={() => handleQuickAvatarAction('remove')}
                style={[
                  styles.photoSheetRow,
                  { backgroundColor: colors.status.errorSoft, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
                ]}
              >
                <Trash2 size={19} color={colors.status.error} />
                <Text style={[typography.body, { color: colors.status.error }]}>
                  Remove Current Photo
                </Text>
              </Pressable>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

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
  profileCenter: {
    alignItems: 'center',
  },
  avatarTouchWrap: {
    position: 'relative',
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 30,
    height: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalAvatarSection: {
    alignItems: 'center',
    gap: 10,
  },
  modalPhotoActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  photoActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  photoSheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  switchTrack: {
    width: 48,
    height: 28,
    borderWidth: 1,
    justifyContent: 'center',
  },
  switchKnobWrap: {
    width: 22,
    height: 22,
  },
  switchKnob: {
    flex: 1,
  },
  logoutBtn: {
    flexDirection: 'row',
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalInput: {
    borderWidth: 1,
  },
});
