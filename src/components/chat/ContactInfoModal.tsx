import React, { useMemo } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Info,
  Mail,
  Pin,
  Star,
  User as UserIcon,
} from 'lucide-react-native';

import { ChatMessage } from '@/services/socketService';
import { resolveMediaUrl } from '@/services/messageService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';

interface ContactInfoModalProps {
  visible: boolean;
  contactName: string;
  contactHandle?: string;
  contactEmail?: string;
  contactAvatar?: string | null;
  contactAbout?: string;
  statusLabel: string;
  isOnline: boolean;
  messages: ChatMessage[];
  isPinned: boolean;
  isFavorite: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
  onOpenImage: (imageUrl: string) => void;
}

export const ContactInfoModal: React.FC<ContactInfoModalProps> = ({
  visible,
  contactName,
  contactHandle,
  contactEmail,
  contactAvatar,
  contactAbout,
  statusLabel,
  isOnline,
  messages,
  isPinned,
  isFavorite,
  onClose,
  onTogglePin,
  onToggleFavorite,
  onOpenImage,
}) => {
  const { colors, isDark, radius, spacing, typography } = useAuroraTheme();
  const insets = useSafeAreaInsets();

  const resolvedContactAvatar = resolveMediaUrl(contactAvatar);

  const sharedImages = useMemo(() => {
    const urls: string[] = [];
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (!m.isDeletedForEveryone && m.messageType === 'image' && m.mediaUrl) {
        const resolved = resolveMediaUrl(m.mediaUrl);
        if (resolved) urls.push(resolved);
      }
      if (urls.length >= 20) break;
    }
    return urls;
  }, [messages]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <AuroraBackground subtle />

        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.bg.glass,
              borderBottomColor: colors.border.subtle,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              gap: spacing.md,
            },
          ]}
        >
          <IconButton
            icon={<ArrowLeft size={20} color={colors.text.primary} />}
            onPress={onClose}
            accessibilityLabel="Close contact info"
          />
          <Text style={[typography.h2, { color: colors.text.primary }]}>
            Contact Info
          </Text>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.xl,
            paddingBottom: Math.max(insets.bottom, spacing.xl),
            gap: spacing.lg,
          }}
        >
          {/* Profile Identity Card */}
          <GlassCard elevated padding={spacing.xl}>
            <LinearGradient
              pointerEvents="none"
              colors={
                isDark
                  ? ['rgba(108, 92, 231, 0.22)', 'rgba(0, 217, 192, 0.08)', 'transparent']
                  : ['rgba(108, 92, 231, 0.14)', 'rgba(0, 217, 192, 0.06)', 'transparent']
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.heroBannerWash}
            />
            <View style={styles.centerCol}>
              <Pressable
                onPress={() => {
                  if (resolvedContactAvatar) {
                    onOpenImage(resolvedContactAvatar);
                  }
                }}
                disabled={!resolvedContactAvatar}
              >
                <Avatar
                  name={contactName}
                  avatarUrl={contactAvatar}
                  size={100}
                  isOnline={isOnline}
                  hasUnreadRing={isOnline}
                />
              </Pressable>

              <Text
                style={[
                  typography.h1,
                  { color: colors.text.primary, marginTop: spacing.md, textAlign: 'center' },
                ]}
              >
                {contactName}
              </Text>

              {contactHandle ? (
                <View
                  style={[
                    styles.handlePill,
                    {
                      backgroundColor: colors.accent.primarySoft,
                      borderColor: colors.border.subtle,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: 3,
                      marginTop: spacing.xs,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.accent.secondary, fontWeight: '700' },
                    ]}
                  >
                    @{contactHandle}
                  </Text>
                </View>
              ) : null}

              <Text
                style={[
                  typography.caption,
                  {
                    color: isOnline ? colors.accent.secondary : colors.text.muted,
                    marginTop: spacing.xs,
                    fontWeight: isOnline ? '600' : '400',
                  },
                ]}
              >
                {statusLabel}
              </Text>
            </View>
          </GlassCard>

          {/* About & Details */}
          <GlassCard padding={spacing.lg}>
            <View style={{ gap: spacing.md }}>
              <View style={[styles.detailRow, { gap: spacing.md }]}>
                <Info size={18} color={colors.accent.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[typography.micro, { color: colors.text.muted }]}>
                    About
                  </Text>
                  <Text
                    style={[
                      typography.body,
                      { color: colors.text.primary, marginTop: 2 },
                    ]}
                  >
                    {contactAbout || 'Hey there! I am using TAVRA.'}
                  </Text>
                </View>
              </View>

              {contactEmail ? (
                <View style={[styles.detailRow, { gap: spacing.md }]}>
                  <Mail size={18} color={colors.accent.secondary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.micro, { color: colors.text.muted }]}>
                      Email
                    </Text>
                    <Text
                      style={[
                        typography.body,
                        { color: colors.text.primary, marginTop: 2 },
                      ]}
                    >
                      {contactEmail}
                    </Text>
                  </View>
                </View>
              ) : null}

              {contactHandle ? (
                <View style={[styles.detailRow, { gap: spacing.md }]}>
                  <UserIcon size={18} color={colors.accent.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[typography.micro, { color: colors.text.muted }]}>
                      User ID
                    </Text>
                    <Text
                      style={[
                        typography.body,
                        { color: colors.text.primary, marginTop: 2 },
                      ]}
                    >
                      @{contactHandle}
                    </Text>
                  </View>
                </View>
              ) : null}
            </View>
          </GlassCard>

          {/* Shared Media Preview */}
          <GlassCard padding={spacing.lg}>
            <View style={styles.mediaHeaderRow}>
              <Text style={[typography.bodySemiBold, { color: colors.text.primary }]}>
                Shared Media
              </Text>
              <Text style={[typography.caption, { color: colors.text.muted }]}>
                {sharedImages.length} {sharedImages.length === 1 ? 'photo' : 'photos'}
              </Text>
            </View>

            {sharedImages.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: spacing.sm, marginTop: spacing.md }}
              >
                {sharedImages.map((uri, idx) => (
                  <Pressable
                    key={`${uri}-${idx}`}
                    onPress={() => onOpenImage(uri)}
                    style={({ pressed }) => [pressed && { opacity: 0.8 }]}
                  >
                    <Image
                      source={{ uri }}
                      style={[
                        styles.mediaThumb,
                        {
                          borderRadius: radius.md,
                          backgroundColor: colors.bg.tertiary,
                        },
                      ]}
                      contentFit="cover"
                    />
                  </Pressable>
                ))}
              </ScrollView>
            ) : (
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.muted, marginTop: spacing.sm },
                ]}
              >
                No shared photos in this chat yet.
              </Text>
            )}
          </GlassCard>

          {/* Quick Actions */}
          <GlassCard padding={spacing.sm}>
            <Pressable
              onPress={onTogglePin}
              style={[
                styles.actionRow,
                { padding: spacing.md, borderRadius: radius.md, gap: spacing.md },
              ]}
            >
              <Pin size={18} color={colors.accent.primary} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                {isPinned ? 'Unpin conversation' : 'Pin conversation'}
              </Text>
            </Pressable>

            <Pressable
              onPress={onToggleFavorite}
              style={[
                styles.actionRow,
                { padding: spacing.md, borderRadius: radius.md, gap: spacing.md },
              ]}
            >
              <Star size={18} color={colors.status.warning} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                {isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
              </Text>
            </Pressable>
          </GlassCard>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  centerCol: {
    alignItems: 'center',
  },
  heroBannerWash: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 118,
  },
  handlePill: {
    borderWidth: 1,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  mediaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mediaThumb: {
    width: 78,
    height: 78,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
