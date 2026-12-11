import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Copy,
  EyeOff,
  Forward,
  Reply,
  Trash2,
} from 'lucide-react-native';
import Animated, { FadeIn, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatMessage } from '@/services/socketService';
import { getMessagePreviewLabel } from '@/services/messageService';
import { useAuroraTheme } from '@/theme';

export const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

interface MessageActionModalProps {
  visible: boolean;
  message: ChatMessage | null;
  currentUserId: string;
  onClose: () => void;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onForward: () => void;
  onDelete: (deleteType: 'for_me' | 'for_everyone') => void;
}

export const MessageActionModal: React.FC<MessageActionModalProps> = ({
  visible,
  message,
  currentUserId,
  onClose,
  onReact,
  onReply,
  onCopy,
  onForward,
  onDelete,
}) => {
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const insets = useSafeAreaInsets();
  const [confirmDeleteMode, setConfirmDeleteMode] = useState(false);

  if (!message) return null;

  const isMine = message.senderId === currentUserId;
  const isDeleted = Boolean(message.isDeletedForEveryone);
  const canCopy = Boolean(message.text?.trim()) && !isDeleted;
  const myReaction = message.reactions?.find(
    (r) => r.userId === currentUserId,
  )?.emoji;

  const handleClose = () => {
    setConfirmDeleteMode(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Animated.View
          entering={FadeIn.duration(160)}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          entering={SlideInDown.springify().damping(20).stiffness(240)}
          style={[
            styles.sheetWrapper,
            {
              backgroundColor: colors.bg.secondary,
              borderColor: colors.border.medium,
              borderTopLeftRadius: radius.xl,
              borderTopRightRadius: radius.xl,
              paddingBottom: Math.max(insets.bottom, spacing.xl),
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
            },
            shadows.soft,
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            <View
              style={[
                styles.handle,
                {
                  backgroundColor: colors.border.medium,
                  borderRadius: radius.full,
                  marginBottom: spacing.lg,
                },
              ]}
            />

            {!isDeleted && !confirmDeleteMode ? (
              <View
                style={[
                  styles.reactionBar,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.full,
                    paddingHorizontal: spacing.sm,
                    paddingVertical: spacing.xs + 2,
                    marginBottom: spacing.lg,
                  },
                ]}
              >
                {QUICK_REACTIONS.map((emoji) => {
                  const isSelected = myReaction === emoji;
                  return (
                    <Pressable
                      key={emoji}
                      style={({ pressed }) => [
                        styles.emojiBtn,
                        { borderRadius: radius.full },
                        isSelected && {
                          backgroundColor: colors.accent.primarySoft,
                          borderWidth: 1,
                          borderColor: colors.accent.primary,
                        },
                        pressed && styles.pressed,
                      ]}
                      onPress={() => {
                        onReact(emoji);
                        handleClose();
                      }}
                    >
                      <Text style={styles.emojiText}>{emoji}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.lg,
                },
              ]}
            >
              {confirmDeleteMode ? (
                <View style={{ padding: spacing.lg }}>
                  <Text
                    style={[
                      typography.h2,
                      { color: colors.text.primary, marginBottom: spacing.xs },
                    ]}
                  >
                    Delete message?
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text.secondary, marginBottom: spacing.lg },
                    ]}
                    numberOfLines={2}
                  >
                    {getMessagePreviewLabel(message)}
                  </Text>

                  {isMine && !isDeleted ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.deleteOptionBtn,
                        {
                          borderRadius: radius.md,
                          paddingVertical: spacing.md,
                          paddingHorizontal: spacing.sm,
                          gap: spacing.md,
                        },
                        pressed && { backgroundColor: colors.status.errorSoft },
                      ]}
                      onPress={() => {
                        setConfirmDeleteMode(false);
                        onDelete('for_everyone');
                      }}
                    >
                      <Trash2 size={20} color={colors.status.error} />
                      <Text
                        style={[
                          typography.bodySemiBold,
                          { color: colors.status.error },
                        ]}
                      >
                        Delete for everyone
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    style={({ pressed }) => [
                      styles.deleteOptionBtn,
                      {
                        borderRadius: radius.md,
                        paddingVertical: spacing.md,
                        paddingHorizontal: spacing.sm,
                        gap: spacing.md,
                      },
                      pressed && { backgroundColor: colors.status.errorSoft },
                    ]}
                    onPress={() => {
                      setConfirmDeleteMode(false);
                      onDelete('for_me');
                    }}
                  >
                    <EyeOff size={20} color={colors.status.error} />
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.status.error },
                      ]}
                    >
                      Delete for me
                    </Text>
                  </Pressable>

                  <Pressable
                    style={({ pressed }) => [
                      styles.deleteCancelBtn,
                      { paddingVertical: spacing.sm, marginTop: spacing.xs },
                      pressed && styles.pressed,
                    ]}
                    onPress={handleClose}
                  >
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.accent.secondary },
                      ]}
                    >
                      Cancel
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  <View
                    style={[
                      styles.previewHeader,
                      {
                        backgroundColor: colors.bg.secondary,
                        borderBottomColor: colors.border.subtle,
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.md,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.secondary },
                      ]}
                      numberOfLines={2}
                    >
                      {getMessagePreviewLabel(message)}
                    </Text>
                  </View>

                  {!isDeleted ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.actionRow,
                        {
                          borderBottomColor: colors.border.subtle,
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.md + 2,
                          gap: spacing.md,
                        },
                        pressed && { backgroundColor: colors.bg.elevated },
                      ]}
                      onPress={() => {
                        handleClose();
                        onReply();
                      }}
                    >
                      <Reply size={20} color={colors.icon.accentSecondary} />
                      <Text
                        style={[typography.body, { color: colors.text.primary }]}
                      >
                        Reply
                      </Text>
                    </Pressable>
                  ) : null}

                  {canCopy ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.actionRow,
                        {
                          borderBottomColor: colors.border.subtle,
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.md + 2,
                          gap: spacing.md,
                        },
                        pressed && { backgroundColor: colors.bg.elevated },
                      ]}
                      onPress={() => {
                        handleClose();
                        onCopy();
                      }}
                    >
                      <Copy size={20} color={colors.icon.accent} />
                      <Text
                        style={[typography.body, { color: colors.text.primary }]}
                      >
                        Copy text
                      </Text>
                    </Pressable>
                  ) : null}

                  {!isDeleted && !message.isUploading ? (
                    <Pressable
                      style={({ pressed }) => [
                        styles.actionRow,
                        {
                          borderBottomColor: colors.border.subtle,
                          paddingHorizontal: spacing.lg,
                          paddingVertical: spacing.md + 2,
                          gap: spacing.md,
                        },
                        pressed && { backgroundColor: colors.bg.elevated },
                      ]}
                      onPress={() => {
                        handleClose();
                        onForward();
                      }}
                    >
                      <Forward size={20} color={colors.icon.primary} />
                      <Text
                        style={[typography.body, { color: colors.text.primary }]}
                      >
                        Forward
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    style={({ pressed }) => [
                      styles.actionRow,
                      styles.lastActionRow,
                      {
                        paddingHorizontal: spacing.lg,
                        paddingVertical: spacing.md + 2,
                        gap: spacing.md,
                      },
                      pressed && { backgroundColor: colors.status.errorSoft },
                    ]}
                    onPress={() => setConfirmDeleteMode(true)}
                  >
                    <Trash2 size={20} color={colors.status.error} />
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.status.error },
                      ]}
                    >
                      Delete
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

export default MessageActionModal;

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetWrapper: {
    width: '100%',
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  handle: {
    width: 42,
    height: 4,
    alignSelf: 'center',
  },
  reactionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  emojiBtn: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: {
    fontSize: 24,
  },
  pressed: {
    transform: [{ scale: 0.9 }],
    opacity: 0.8,
  },
  card: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
  },
  previewHeader: {
    borderBottomWidth: 1,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  lastActionRow: {
    borderBottomWidth: 0,
  },
  deleteOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deleteCancelBtn: {
    alignItems: 'flex-end',
  },
});
