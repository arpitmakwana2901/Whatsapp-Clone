import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import {
  Ban,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Forward,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { ChatMessage } from '@/services/socketService';
import { formatFileSize, resolveMediaUrl } from '@/services/messageService';
import { useAuroraTheme } from '@/theme';
import { VoiceNotePlayer } from './VoiceNotePlayer';

interface MessageBubbleProps {
  message: ChatMessage;
  isMine: boolean;
  currentUserId: string;
  contactName: string;
  activeAudioId: string | null;
  onStartPlayAudio: (id: string) => void;
  onLongPress: (message: ChatMessage) => void;
  onOpenImage: (imageUrl: string) => void;
  onPressReplyQuote: (messageId: string) => void;
  onReactionPress: (message: ChatMessage, emoji: string) => void;
  isHighlighted?: boolean;
  index?: number;
}

const getReplySnippet = (
  replyTo: NonNullable<ChatMessage['replyTo']>,
): string => {
  if (replyTo.messageType === 'image') {
    return replyTo.text ? `📷 ${replyTo.text}` : '📷 Photo';
  }
  if (replyTo.messageType === 'audio') {
    return '🎤 Voice message';
  }
  if (replyTo.messageType === 'file') {
    return replyTo.text ? `📄 ${replyTo.text}` : '📄 Document';
  }
  return replyTo.text || '';
};

const getFileExtensionLabel = (
  fileName?: string | null,
  mimeType?: string | null,
): string => {
  if (fileName && fileName.includes('.')) {
    return fileName.split('.').pop()?.toUpperCase().slice(0, 6) || 'FILE';
  }
  if (mimeType && mimeType.includes('/')) {
    return mimeType.split('/').pop()?.toUpperCase().slice(0, 6) || 'FILE';
  }
  return 'FILE';
};

export const MessageBubble: React.FC<MessageBubbleProps> = React.memo(
  ({
    message,
    isMine,
    currentUserId,
    contactName,
    activeAudioId,
    onStartPlayAudio,
    onLongPress,
    onOpenImage,
    onPressReplyQuote,
    onReactionPress,
    isHighlighted = false,
    index = 0,
  }) => {
    const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
    const messageId = message._id || message.id || '';
    const resolvedMedia = resolveMediaUrl(message.mediaUrl);
    const messageType = message.messageType || 'text';

    const groupedReactions = useMemo(() => {
      if (!Array.isArray(message.reactions) || message.reactions.length === 0) {
        return [];
      }
      const map = new Map<
        string,
        { emoji: string; count: number; reactedByMe: boolean }
      >();
      for (const r of message.reactions) {
        const existing = map.get(r.emoji);
        const isByMe = r.userId === currentUserId;
        if (existing) {
          existing.count += 1;
          if (isByMe) existing.reactedByMe = true;
        } else {
          map.set(r.emoji, {
            emoji: r.emoji,
            count: 1,
            reactedByMe: isByMe,
          });
        }
      }
      return Array.from(map.values());
    }, [message.reactions, currentUserId]);

    const handleLongPress = () => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      onLongPress(message);
    };

    const handleOpenFile = async () => {
      if (!resolvedMedia || message.isUploading) return;
      try {
        if (Platform.OS === 'web') {
          await Linking.openURL(resolvedMedia);
        } else {
          await WebBrowser.openBrowserAsync(resolvedMedia);
        }
      } catch {
        Linking.openURL(resolvedMedia).catch(() => {});
      }
    };

    const timeString = new Date(message.createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const primaryTextColor = isMine ? colors.text.onSent : colors.text.primary;
    const secondaryMetaColor = isMine
      ? 'rgba(255, 255, 255, 0.78)'
      : colors.text.muted;

    const bubbleRadiusStyle = isMine
      ? {
          borderTopLeftRadius: radius.xl - 4,
          borderTopRightRadius: radius.xl - 4,
          borderBottomLeftRadius: radius.xl - 4,
          borderBottomRightRadius: radius.xs,
        }
      : {
          borderTopLeftRadius: radius.xl - 4,
          borderTopRightRadius: radius.xl - 4,
          borderBottomRightRadius: radius.xl - 4,
          borderBottomLeftRadius: radius.xs,
        };

    const renderStatusTick = (status?: string) => {
      if (status === 'seen') {
        return <CheckCheck size={14} color={colors.accent.secondary} />;
      }
      if (status === 'delivered') {
        return <CheckCheck size={14} color={secondaryMetaColor} />;
      }
      return <Check size={14} color={secondaryMetaColor} />;
    };

    if (message.isDeletedForEveryone) {
      return (
        <Animated.View
          entering={FadeInDown.duration(200).delay(Math.min(index * 18, 120))}
          style={[
            styles.outerWrapper,
            isMine ? styles.outerMine : styles.outerOther,
          ]}
        >
          <Pressable
            onLongPress={handleLongPress}
            delayLongPress={300}
            style={[
              styles.bubbleInner,
              bubbleRadiusStyle,
              {
                backgroundColor: colors.bg.tertiary,
                borderWidth: 1,
                borderColor: colors.border.subtle,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm + 2,
              },
            ]}
          >
            <View style={[styles.deletedRow, { gap: spacing.xs + 2 }]}>
              <Ban size={14} color={colors.text.muted} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.muted, fontStyle: 'italic' },
                ]}
              >
                {isMine ? 'You deleted this message' : 'This message was deleted'}
              </Text>
            </View>
            <View style={[styles.messageMeta, { marginTop: spacing.xs }]}>
              <Text style={[typography.micro, { color: colors.text.muted }]}>
                {timeString}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
      );
    }

    const renderBubbleBody = () => (
      <>
        {message.isForwarded ? (
          <View style={[styles.forwardedRow, { gap: spacing.xs, marginBottom: spacing.xs }]}>
            <Forward size={12} color={secondaryMetaColor} />
            <Text
              style={[
                typography.micro,
                { color: secondaryMetaColor, fontStyle: 'italic' },
              ]}
            >
              Forwarded
            </Text>
          </View>
        ) : null}

        {message.replyTo && message.replyTo.messageId ? (
          <Pressable
            style={[
              styles.replyBox,
              {
                borderRadius: radius.sm + 2,
                backgroundColor: isMine
                  ? 'rgba(255, 255, 255, 0.16)'
                  : colors.bg.tertiary,
                borderColor: isMine
                  ? 'rgba(255, 255, 255, 0.18)'
                  : colors.border.subtle,
                marginBottom: spacing.sm,
              },
            ]}
            onPress={() => onPressReplyQuote(message.replyTo!.messageId)}
          >
            <LinearGradient
              colors={colors.accent.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={styles.replyAccentBar}
            />
            <View
              style={[
                styles.replyContent,
                { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs + 2 },
              ]}
            >
              <Text
                style={[
                  typography.micro,
                  {
                    color: isMine ? colors.text.onSent : colors.accent.secondary,
                    fontWeight: '700',
                    marginBottom: 1,
                  },
                ]}
                numberOfLines={1}
              >
                {message.replyTo.senderId === currentUserId
                  ? 'You'
                  : message.replyTo.senderName || contactName}
              </Text>
              <Text
                style={[
                  typography.caption,
                  {
                    color: isMine
                      ? 'rgba(255, 255, 255, 0.85)'
                      : colors.text.secondary,
                  },
                ]}
                numberOfLines={2}
              >
                {getReplySnippet(message.replyTo)}
              </Text>
            </View>
          </Pressable>
        ) : null}

        {messageType === 'image' && resolvedMedia ? (
          <View style={[styles.imageWrapper, { borderRadius: radius.md }]}>
            <Pressable
              onPress={() => {
                if (!message.isUploading) onOpenImage(resolvedMedia);
              }}
              onLongPress={handleLongPress}
              delayLongPress={280}
            >
              <Image
                source={{ uri: resolvedMedia }}
                style={[
                  styles.messageImage,
                  {
                    borderRadius: radius.md,
                    backgroundColor: colors.bg.secondary,
                  },
                ]}
                contentFit="cover"
                transition={200}
              />
              {message.isUploading ? (
                <View style={[styles.uploadOverlay, { borderRadius: radius.md }]}>
                  <ActivityIndicator size="small" color={colors.text.onAccent} />
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.text.onAccent, fontWeight: '600' },
                    ]}
                  >
                    Sending...
                  </Text>
                </View>
              ) : null}
            </Pressable>
            {message.text ? (
              <Text
                style={[
                  typography.body,
                  styles.captionText,
                  { color: primaryTextColor, marginTop: spacing.xs + 2 },
                ]}
              >
                {message.text}
              </Text>
            ) : null}
          </View>
        ) : null}

        {messageType === 'file' ? (
          <View style={styles.fileOuter}>
            <Pressable
              style={[
                styles.fileCard,
                {
                  borderRadius: radius.md,
                  padding: spacing.sm,
                  gap: spacing.sm + 2,
                  backgroundColor: isMine
                    ? 'rgba(255, 255, 255, 0.16)'
                    : colors.bg.tertiary,
                },
              ]}
              onPress={handleOpenFile}
              onLongPress={handleLongPress}
              delayLongPress={280}
            >
              <LinearGradient
                colors={colors.accent.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.fileIconBox, { borderRadius: radius.sm + 2 }]}
              >
                {message.isUploading ? (
                  <ActivityIndicator size="small" color={colors.text.onAccent} />
                ) : (
                  <FileText size={20} color={colors.text.onAccent} />
                )}
              </LinearGradient>
              <View style={styles.fileInfo}>
                <Text
                  style={[
                    typography.caption,
                    { color: primaryTextColor, fontWeight: '600' },
                  ]}
                  numberOfLines={2}
                >
                  {message.fileName || 'Document'}
                </Text>
                <Text
                  style={[
                    typography.micro,
                    { color: secondaryMetaColor, marginTop: 2 },
                  ]}
                >
                  {getFileExtensionLabel(message.fileName, message.mimeType)}
                  {message.fileSize ? ` • ${formatFileSize(message.fileSize)}` : ''}
                </Text>
              </View>
              <ExternalLink size={16} color={secondaryMetaColor} />
            </Pressable>
            {message.text ? (
              <Text
                style={[
                  typography.body,
                  styles.captionText,
                  { color: primaryTextColor, marginTop: spacing.xs + 2 },
                ]}
              >
                {message.text}
              </Text>
            ) : null}
          </View>
        ) : null}

        {messageType === 'audio' ? (
          <VoiceNotePlayer
            audioUri={resolvedMedia}
            durationSec={message.audioDuration}
            waveform={message.waveform}
            isMine={isMine}
            messageId={messageId}
            activeAudioId={activeAudioId}
            onStartPlay={onStartPlayAudio}
            isUploading={message.isUploading}
          />
        ) : null}

        {messageType === 'text' ? (
          <Text style={[typography.body, { color: primaryTextColor }]}>
            {message.text}
          </Text>
        ) : null}

        {/* Time + Checkmarks inside bubble bottom-right for sent; or bottom-right/below */}
        {isMine ? (
          <View style={[styles.messageMeta, { marginTop: spacing.xs }]}>
            {message.uploadFailed ? (
              <Text
                style={[
                  typography.micro,
                  { color: colors.status.error, fontWeight: '700' },
                ]}
              >
                Failed •{' '}
              </Text>
            ) : null}
            <Text style={[typography.micro, { color: secondaryMetaColor }]}>
              {timeString}
            </Text>
            <View style={styles.statusIndicator}>
              {message.isUploading ? (
                <Clock size={12} color={secondaryMetaColor} />
              ) : (
                renderStatusTick(message.status)
              )}
            </View>
          </View>
        ) : null}
      </>
    );

    return (
      <Animated.View
        entering={FadeInDown.duration(200).delay(Math.min(index * 16, 120))}
        style={[
          styles.outerWrapper,
          isMine ? styles.outerMine : styles.outerOther,
          groupedReactions.length > 0
            ? { marginBottom: spacing.xl }
            : { marginBottom: spacing.sm },
        ]}
      >
        <Pressable onLongPress={handleLongPress} delayLongPress={280}>
          {isMine ? (
            <LinearGradient
              colors={colors.accent.sentGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.bubbleInner,
                bubbleRadiusStyle,
                shadows.soft,
                {
                  paddingHorizontal: spacing.md + 2,
                  paddingTop: spacing.sm + 2,
                  paddingBottom: spacing.sm,
                },
                isHighlighted && {
                  borderWidth: 2,
                  borderColor: colors.accent.secondary,
                },
              ]}
            >
              {renderBubbleBody()}
            </LinearGradient>
          ) : (
            <View
              style={[
                styles.bubbleInner,
                bubbleRadiusStyle,
                shadows.soft,
                {
                  backgroundColor: colors.bg.secondary,
                  borderWidth: 1,
                  borderColor: isHighlighted
                    ? colors.accent.secondary
                    : colors.border.subtle,
                  paddingHorizontal: spacing.md + 2,
                  paddingTop: spacing.sm + 2,
                  paddingBottom: spacing.sm + 1,
                },
                isHighlighted && { borderWidth: 2 },
              ]}
            >
              {renderBubbleBody()}
            </View>
          )}
        </Pressable>

        {!isMine ? (
          <View
            style={[
              styles.receivedTimeBelow,
              {
                marginTop: spacing.xs,
                marginLeft: spacing.xs,
                marginBottom: groupedReactions.length > 0 ? spacing.sm : 0,
              },
            ]}
          >
            <Text style={[typography.micro, { color: colors.text.muted }]}>
              {timeString}
            </Text>
          </View>
        ) : null}

        {groupedReactions.length > 0 ? (
          <View
            style={[
              styles.reactionsContainer,
              isMine ? styles.reactionsMine : styles.reactionsOther,
              !isMine && { bottom: 4 },
            ]}
          >
            {groupedReactions.map((r) => (
              <Pressable
                key={r.emoji}
                style={[
                  styles.reactionPill,
                  shadows.soft,
                  {
                    backgroundColor: r.reactedByMe
                      ? colors.accent.primarySoft
                      : colors.bg.secondary,
                    borderColor: r.reactedByMe
                      ? colors.accent.primary
                      : colors.border.medium,
                    borderRadius: radius.full,
                  },
                ]}
                onPress={() => onReactionPress(message, r.emoji)}
              >
                <Text style={styles.reactionEmoji}>{r.emoji}</Text>
                {r.count > 1 ? (
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: r.reactedByMe
                          ? colors.accent.primary
                          : colors.text.secondary,
                        fontWeight: '700',
                      },
                    ]}
                  >
                    {r.count}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        ) : null}
      </Animated.View>
    );
  },
);

MessageBubble.displayName = 'MessageBubble';

export default MessageBubble;

const styles = StyleSheet.create({
  outerWrapper: {
    maxWidth: '78%',
    position: 'relative',
  },
  outerMine: {
    alignSelf: 'flex-end',
  },
  outerOther: {
    alignSelf: 'flex-start',
  },
  bubbleInner: {
    overflow: 'hidden',
  },
  deletedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  forwardedRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  replyBox: {
    flexDirection: 'row',
    overflow: 'hidden',
    minWidth: 160,
    borderWidth: 1,
  },
  replyAccentBar: {
    width: 3,
    alignSelf: 'stretch',
  },
  replyContent: {
    flex: 1,
  },
  imageWrapper: {
    overflow: 'hidden',
    position: 'relative',
  },
  messageImage: {
    width: 224,
    height: 224,
  },
  uploadOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(10, 14, 26, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  captionText: {
    paddingHorizontal: 2,
  },
  fileOuter: {
    minWidth: 204,
  },
  fileCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fileIconBox: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileInfo: {
    flex: 1,
  },
  messageMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    alignSelf: 'flex-end',
  },
  receivedTimeBelow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusIndicator: {
    marginLeft: 4,
  },
  reactionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    position: 'absolute',
    bottom: -14,
  },
  reactionsMine: {
    right: 8,
  },
  reactionsOther: {
    left: 8,
  },
  reactionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    gap: 3,
  },
  reactionEmoji: {
    fontSize: 13,
  },
});
