// src/components/status/StatusViewerModal.tsx
// Full-screen multi-slide Status viewer with view tracking, owner viewers sheet, and delete support.

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Eye, Trash2, X } from 'lucide-react-native';

import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { resolveMediaUrl } from '@/services/messageService';
import { StatusItem } from '@/services/statusService';
import { useAuroraTheme } from '@/theme';
import { formatMessageTime } from '@/utils/formatters';

interface StatusViewerModalProps {
  visible: boolean;
  ownerName: string;
  ownerAvatar?: string | null;
  isMine: boolean;
  statuses: StatusItem[];
  initialIndex?: number;
  onClose: () => void;
  onMarkViewed: (statusId: string) => void;
  onDeleteStatus: (statusId: string) => Promise<void>;
}

export const StatusViewerModal: React.FC<StatusViewerModalProps> = ({
  visible,
  ownerName,
  ownerAvatar,
  isMine,
  statuses,
  initialIndex = 0,
  onClose,
  onMarkViewed,
  onDeleteStatus,
}) => {
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [isViewersOpen, setIsViewersOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const safeIndex =
    statuses.length > 0 ? Math.min(Math.max(0, activeIndex), statuses.length - 1) : 0;
  const currentStatus = statuses[safeIndex] || null;

  useEffect(() => {
    if (!visible || !currentStatus || isMine || currentStatus.hasViewed) {
      return;
    }
    onMarkViewed(currentStatus.id);
  }, [visible, currentStatus, isMine, onMarkViewed]);

  if (!visible || !currentStatus) {
    return null;
  }

  const resolvedMedia = resolveMediaUrl(currentStatus.mediaUrl);
  const gradientColors: readonly [string, string] =
    Array.isArray(currentStatus.backgroundColors) &&
    currentStatus.backgroundColors.length >= 2
      ? [currentStatus.backgroundColors[0], currentStatus.backgroundColors[1]]
      : [colors.accent.gradient[0], colors.accent.gradient[1]];

  const handlePrevious = () => {
    if (isViewersOpen) {
      setIsViewersOpen(false);
      return;
    }
    if (safeIndex > 0) {
      setActiveIndex(safeIndex - 1);
    }
  };

  const handleNext = () => {
    if (isViewersOpen) {
      setIsViewersOpen(false);
      return;
    }
    if (safeIndex < statuses.length - 1) {
      setActiveIndex(safeIndex + 1);
    } else {
      onClose();
    }
  };

  const handleConfirmDelete = () => {
    if (isDeleting) return;
    Alert.alert('Delete Status', 'Delete this status update for everyone?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setIsDeleting(true);
          try {
            await onDeleteStatus(currentStatus.id);
          } finally {
            setIsDeleting(false);
          }
        },
      },
    ]);
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView style={[styles.root, { backgroundColor: '#070B14' }]}>
        {/* Progress Bars */}
        <View
          style={[
            styles.progressRow,
            { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: 6 },
          ]}
        >
          {statuses.map((item, idx) => (
            <View key={item.id} style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width:
                      idx < safeIndex ? '100%' : idx === safeIndex ? '100%' : '0%',
                    opacity: idx <= safeIndex ? 1 : 0.25,
                  },
                ]}
              />
            </View>
          ))}
        </View>

        {/* Header */}
        <View
          style={[
            styles.header,
            { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
          ]}
        >
          <View style={[styles.authorRow, { gap: spacing.md, flex: 1 }]}>
            <Avatar name={ownerName} avatarUrl={ownerAvatar} size={42} />
            <View style={{ flex: 1 }}>
              <Text style={[typography.bodySemiBold, { color: '#FFFFFF' }]} numberOfLines={1}>
                {isMine ? 'My Status' : ownerName}
              </Text>
              <Text style={[typography.micro, { color: 'rgba(255,255,255,0.68)' }]}>
                {formatMessageTime(currentStatus.createdAt) || 'Just now'}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, { gap: spacing.xs }]}>
            {isMine ? (
              <IconButton
                icon={
                  isDeleting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Trash2 size={18} color="#FF6B81" />
                  )
                }
                onPress={handleConfirmDelete}
                accessibilityLabel="Delete status"
              />
            ) : null}
            <IconButton
              icon={<X size={20} color="#FFFFFF" />}
              onPress={onClose}
              accessibilityLabel="Close status viewer"
            />
          </View>
        </View>

        {/* Slide Content with Left/Right Tap Navigation */}
        <View style={styles.stage}>
          {currentStatus.type === 'image' && resolvedMedia ? (
            <View style={styles.imageStage}>
              <Image
                source={{ uri: resolvedMedia }}
                style={styles.fullImage}
                contentFit="contain"
                transition={150}
              />
              {currentStatus.text ? (
                <View
                  style={[
                    styles.captionOverlay,
                    { paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
                  ]}
                >
                  <Text
                    style={[
                      typography.body,
                      { color: '#FFFFFF', textAlign: 'center' },
                    ]}
                  >
                    {currentStatus.text}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={[styles.textStage, { padding: spacing.xxl }]}>
              <LinearGradient
                colors={gradientColors}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.storyCard,
                  shadows.glow,
                  { borderRadius: radius.xl, padding: spacing.xxl },
                ]}
              >
                <Text
                  style={[
                    typography.h1,
                    { color: '#FFFFFF', textAlign: 'center' },
                  ]}
                >
                  {currentStatus.text}
                </Text>
              </LinearGradient>
            </View>
          )}

          {/* Tap zones for previous/next slide */}
          <View style={styles.tapOverlay} pointerEvents="box-none">
            <Pressable
              style={styles.tapLeft}
              onPress={handlePrevious}
              accessibilityLabel="Previous status"
            />
            <Pressable
              style={styles.tapRight}
              onPress={handleNext}
              accessibilityLabel="Next status"
            />
          </View>
        </View>

        {/* Owner Footer: Views Counter */}
        {isMine ? (
          <View style={[styles.footer, { paddingBottom: spacing.md }]}>
            <Pressable
              onPress={() => setIsViewersOpen((prev) => !prev)}
              style={({ pressed }) => [
                styles.viewsPill,
                {
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm,
                  opacity: pressed ? 0.8 : 1,
                },
              ]}
            >
              <Eye size={16} color="#FFFFFF" />
              <Text style={[typography.caption, { color: '#FFFFFF', fontWeight: '600' }]}>
                {currentStatus.viewsCount}{' '}
                {currentStatus.viewsCount === 1 ? 'view' : 'views'}
              </Text>
            </Pressable>
          </View>
        ) : null}

        {/* Owner Viewers Drawer */}
        {isMine && isViewersOpen ? (
          <View
            style={[
              styles.viewersSheet,
              {
                backgroundColor: colors.bg.secondary,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                padding: spacing.lg,
              },
            ]}
          >
            <View style={[styles.viewersHeader, { marginBottom: spacing.md }]}>
              <Text style={[typography.bodySemiBold, { color: colors.text.primary }]}>
                Viewed by {currentStatus.viewsCount}
              </Text>
              <Pressable onPress={() => setIsViewersOpen(false)}>
                <Text style={[typography.caption, { color: colors.accent.primary }]}>
                  Close
                </Text>
              </Pressable>
            </View>

            {currentStatus.viewers.length === 0 ? (
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.muted, paddingVertical: spacing.md },
                ]}
              >
                No views yet.
              </Text>
            ) : (
              <FlatList
                data={currentStatus.viewers}
                keyExtractor={(item) => item.userId}
                style={{ maxHeight: 220 }}
                ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
                renderItem={({ item }) => (
                  <View style={[styles.viewerRow, { gap: spacing.md }]}>
                    <Avatar
                      name={item.fullName}
                      avatarUrl={item.avatarUrl}
                      size={40}
                    />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[typography.bodySemiBold, { color: colors.text.primary }]}
                        numberOfLines={1}
                      >
                        {item.fullName}
                      </Text>
                      <Text style={[typography.micro, { color: colors.text.muted }]}>
                        {formatMessageTime(item.viewedAt)}
                      </Text>
                    </View>
                  </View>
                )}
              />
            )}
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  progressTrack: {
    flex: 1,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stage: {
    flex: 1,
    position: 'relative',
  },
  imageStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  captionOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  textStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyCard: {
    width: '100%',
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
  },
  tapLeft: {
    flex: 35,
  },
  tapRight: {
    flex: 65,
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 8,
  },
  viewsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  viewersSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  viewersHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
