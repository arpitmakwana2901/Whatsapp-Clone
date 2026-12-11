import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BadgeCheck,
  Camera,
  Edit3,
  Eye,
  Images,
  Phone,
  Trash2,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { AppButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { useAuth } from '@/context/AuthContext';
import { resolveMediaUrl } from '@/services/messageService';
import { updateUserProfile } from '@/services/userService';
import { useToastStore } from '@/store/useToastStore';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraTheme } from '@/theme';

interface PickedAvatar {
  uri: string;
  name: string;
  mimeType: string;
  webFile?: any;
}

/**
 * Shared Profile hero card with photo picker/viewer and Edit Profile modal.
 */
export const UserProfileSection: React.FC = () => {
  const { user, token, updateUserInSession } = useAuth();
  const showToast = useToastStore((s) => s.showToast);
  const { displayNameOverride, bio, phoneDisplay, updateProfile } = useUserStore();
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const [photoViewerVisible, setPhotoViewerVisible] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false);

  const activeName =
    user?.fullName ||
    user?.name ||
    displayNameOverride.trim() ||
    'Aurora User';
  const activeAbout = user?.about || bio;
  const activeAvatarUrl = user?.avatarUrl || null;
  const activePhone = user?.mobileNumber || phoneDisplay;

  const [draftName, setDraftName] = useState(activeName);
  const [draftBio, setDraftBio] = useState(activeAbout);
  const [draftPhone, setDraftPhone] = useState(activePhone);
  const [draftAvatar, setDraftAvatar] = useState<PickedAvatar | null>(null);
  const [removeAvatarFlag, setRemoveAvatarFlag] = useState(false);

  const openEditProfile = () => {
    setDraftName(activeName);
    setDraftBio(activeAbout);
    setDraftPhone(activePhone);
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
        () => { },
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
        () => { },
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

  return (
    <>
      <Animated.View entering={FadeInDown.duration(220)}>
        <GlassCard elevated padding={0} style={{ overflow: 'hidden' }}>
          {/* Layered Emerald Cover Header */}
          <LinearGradient
            pointerEvents="none"
            colors={
              isDark
                ? ['#054740', '#0D6659']
                : ['#075E54', '#128C7E']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.profileBannerWash}
          >
            <View style={styles.bannerOrbOne} />
            <View style={styles.bannerOrbTwo} />
          </LinearGradient>

          <View
            style={[
              styles.profileCenter,
              {
                paddingHorizontal: spacing.xl,
                paddingBottom: spacing.xl,
                paddingTop: 38,
              },
            ]}
          >
            <Pressable
              onPress={() => setPhotoSheetVisible(true)}
              style={({ pressed }) => [
                styles.avatarTouchWrap,
                pressed && { opacity: 0.9 },
              ]}
              accessibilityLabel="Change profile photo"
            >
              <View
                style={[
                  styles.avatarHalo,
                  shadows.soft,
                  {
                    backgroundColor: colors.bg.secondary,
                    borderColor: colors.bg.secondary,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Avatar
                  name={activeName}
                  avatarUrl={activeAvatarUrl}
                  size={100}
                  ringGradient={['#25D366', '#128C7E', '#075E54']}
                />
              </View>
              <View
                style={[
                  styles.avatarCameraBadge,
                  {
                    backgroundColor: colors.accent.primary,
                    borderColor: colors.bg.secondary,
                    borderRadius: radius.full,
                  },
                ]}
              >
                {isUploadingPhoto ? (
                  <ActivityIndicator size="small" color={colors.text.onAccent} />
                ) : (
                  <Camera size={15} color={colors.text.onAccent} />
                )}
              </View>
            </Pressable>

            <View style={[styles.nameVerifyRow, { marginTop: spacing.md, gap: 6 }]}>
              <Text
                style={[typography.h1, { color: colors.text.primary }]}
                numberOfLines={1}
              >
                {activeName}
              </Text>
              {user?.isEmailVerified ? (
                <BadgeCheck size={19} color={isDark ? colors.icon.primary : colors.accent.bright} />
              ) : null}
            </View>

            <View
              style={[
                styles.identityRow,
                { marginTop: spacing.xs + 2, gap: spacing.xs + 2 },
              ]}
            >
              {activePhone ? (
                <View
                  style={[
                    styles.handleBadge,
                    styles.phoneBadgeRow,
                    {
                      backgroundColor: colors.bg.tertiary,
                      borderColor: colors.border.subtle,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 4,
                      gap: 5,
                    },
                  ]}
                >
                  <Phone size={11} color={colors.icon.secondary} />
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.text.secondary, fontWeight: '600' },
                    ]}
                    numberOfLines={1}
                  >
                    {activePhone}
                  </Text>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={openEditProfile}
              style={({ pressed }) => [
                styles.aboutBox,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.lg,
                  paddingHorizontal: spacing.md + 2,
                  paddingVertical: spacing.md,
                  marginTop: spacing.lg,
                  marginBottom: spacing.lg,
                  opacity: pressed ? 0.86 : 1,
                },
              ]}
              accessibilityLabel="Edit about information"
            >
              <View style={styles.aboutHeaderRow}>
                <Text
                  style={[
                    typography.micro,
                    {
                      color: colors.accent.primary,
                      fontWeight: '700',
                      letterSpacing: 0.9,
                    },
                  ]}
                >
                  ABOUT
                </Text>
                <Edit3 size={12} color={colors.icon.muted} />
              </View>
              <Text
                style={[
                  typography.body,
                  {
                    color: colors.text.primary,
                    marginTop: 4,
                    fontSize: 13.5,
                    lineHeight: 19,
                  },
                ]}
                numberOfLines={2}
              >
                {activeAbout}
              </Text>
            </Pressable>

            <View style={[styles.profileActionsRow, { gap: spacing.sm + 2 }]}>
              <AppButton
                label="Edit Profile"
                icon={<Edit3 size={14} color={colors.text.onAccent} />}
                colorsOverride={isDark ? ['#054D42', '#054D42'] : undefined}
                compact
                onPress={openEditProfile}
              />
              <Pressable
                onPress={() => setPhotoSheetVisible(true)}
                style={({ pressed }) => [
                  styles.secondaryActionBtn,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.medium,
                    borderRadius: radius.full,
                    paddingHorizontal: spacing.md + 4,
                    paddingVertical: spacing.sm + 1,
                    gap: 6,
                  },
                  pressed && { opacity: 0.78 },
                ]}
              >
                <Camera size={14} color={colors.icon.primary} />
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.primary, fontWeight: '600' },
                  ]}
                >
                  Change Photo
                </Text>
              </Pressable>
            </View>
          </View>
        </GlassCard>
      </Animated.View>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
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
                  backgroundColor: colors.bg.glassStrong,
                  borderColor: colors.border.medium,
                  borderRadius: radius.xl,
                  maxHeight: '88%',
                  overflow: 'hidden',
                },
              ]}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{
                  padding: spacing.xl,
                  gap: spacing.md,
                }}
              >
                <View style={styles.modalHeader}>
                  <Text style={[typography.h2, { color: colors.text.primary }]}>
                    Edit Profile
                  </Text>
                  <IconButton
                    icon={<X size={18} color={colors.icon.secondary} />}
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
                    size={80}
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
                      <Images size={14} color={colors.icon.accent} />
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
                      <Camera size={14} color={colors.icon.primary} />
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

                <AppButton
                  label={isSavingProfile ? 'Saving...' : 'Save Changes'}
                  loading={isSavingProfile}
                  onPress={handleSaveProfile}
                  style={{ marginTop: spacing.sm }}
                />
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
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
                backgroundColor: colors.bg.glassStrong,
                borderColor: colors.border.medium,
                borderRadius: radius.xl,
                padding: spacing.xl,
                gap: spacing.sm,
              },
            ]}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: colors.border.medium, borderRadius: radius.full },
              ]}
            />
            <Text style={[typography.h2, { color: colors.text.primary, marginBottom: spacing.xs }]}>
              Profile Photo
            </Text>

            {activeAvatarUrl ? (
              <Pressable
                onPress={() => {
                  setPhotoSheetVisible(false);
                  setPhotoViewerVisible(true);
                }}
                style={[
                  styles.photoSheetRow,
                  { backgroundColor: colors.bg.tertiary, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
                ]}
              >
                <Eye size={19} color={colors.icon.accentSecondary} />
                <Text style={[typography.body, { color: colors.text.primary }]}>
                  View Photo
                </Text>
              </Pressable>
            ) : null}

            <Pressable
              onPress={() => handleQuickAvatarAction('camera')}
              style={[
                styles.photoSheetRow,
                { backgroundColor: colors.bg.tertiary, borderRadius: radius.md, padding: spacing.md, gap: spacing.md },
              ]}
            >
              <Camera size={19} color={colors.icon.accent} />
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
              <Images size={19} color={colors.icon.accentSecondary} />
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

      {/* Full-Screen Profile Photo Lightbox */}
      <Modal
        visible={photoViewerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPhotoViewerVisible(false)}
      >
        <SafeAreaView
          style={[styles.photoViewerRoot, { backgroundColor: colors.bg.primary }]}
        >
          <View
            style={[
              styles.photoViewerBar,
              { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
            ]}
          >
            <Text style={[typography.h2, { color: colors.text.primary }]}>
              {activeName}
            </Text>
            <IconButton
              icon={<X size={20} color={colors.icon.primary} />}
              onPress={() => setPhotoViewerVisible(false)}
              accessibilityLabel="Close profile photo viewer"
            />
          </View>
          {resolveMediaUrl(activeAvatarUrl) ? (
            <Image
              source={{ uri: resolveMediaUrl(activeAvatarUrl)! }}
              style={styles.photoViewerImage}
              contentFit="contain"
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  profileBannerWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 92,
    overflow: 'hidden',
  },
  bannerOrbOne: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    top: -54,
    right: -24,
  },
  bannerOrbTwo: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    bottom: -44,
    left: -18,
  },
  profileCenter: {
    alignItems: 'center',
  },
  avatarHalo: {
    padding: 3,
    borderWidth: 1,
  },
  nameVerifyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
  },
  handleBadge: {
    borderWidth: 1,
  },
  phoneBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  aboutBox: {
    width: '100%',
    borderWidth: 1,
  },
  aboutHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  profileActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    alignSelf: 'center',
    marginBottom: 6,
  },
  photoViewerRoot: {
    flex: 1,
  },
  photoViewerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  photoViewerImage: {
    flex: 1,
    width: '100%',
  },
  avatarTouchWrap: {
    position: 'relative',
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: 0,
    width: 32,
    height: 32,
    borderWidth: 2.5,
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
