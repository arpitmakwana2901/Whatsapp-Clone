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
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import {
  Ban,
  Check,
  CheckCheck,
  Clock,
  ExternalLink,
  FileText,
  Film,
  Forward,
  Play,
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

const isVideoAttachment = (
  fileName?: string | null,
  mimeType?: string | null,
): boolean => {
  if (mimeType?.toLowerCase().startsWith('video/')) return true;
  if (fileName && /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(fileName)) return true;
  return false;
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
    const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();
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
      } catch (error) {
        console.warn('[MEDIA RENDER] Failed to open attachment in browser', {
          messageId,
          mediaUrl: resolvedMedia,
          fileName: message.fileName,
          mimeType: message.mimeType,
          error,
        });
        Linking.openURL(resolvedMedia).catch((fallbackError) => {
          console.error('[MEDIA RENDER] Attachment fallback download failed', {
            messageId,
            mediaUrl: resolvedMedia,
            fileName: message.fileName,
            mimeType: message.mimeType,
            error: fallbackError,
          });
        });
      }
    };

    const timeString = new Date(message.createdAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    const primaryTextColor = isMine
      ? colors.bubble.sentText
      : colors.bubble.receivedText;
    const secondaryMetaColor = isMine
      ? colors.bubble.sentMeta
      : colors.bubble.receivedMeta;
    const replyBoxBg = isMine
      ? colors.bubble.sentReplyBg
      : colors.bubble.receivedReplyBg;
    const replyBoxBorder = isMine
      ? colors.bubble.sentBorder
      : colors.bubble.receivedBorder;
    const replySenderColor = isDark
      ? colors.accent.bright
      : colors.accent.primary;
    const isVideo = isVideoAttachment(message.fileName, message.mimeType);

    const bubbleRadiusStyle = isMine
      ? {
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          borderBottomLeftRadius: radius.lg,
          borderBottomRightRadius: radius.xs,
        }
      : {
          borderTopLeftRadius: radius.lg,
          borderTopRightRadius: radius.lg,
          borderBottomRightRadius: radius.lg,
          borderBottomLeftRadius: radius.xs,
        };

    const renderStatusTick = (status?: string) => {
      if (status === 'seen') {
        return <CheckCheck size={14} strokeWidth={2.4} color={colors.tick.read} />;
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
                backgroundColor: replyBoxBg,
                borderColor: replyBoxBorder,
                marginBottom: spacing.sm,
              },
            ]}
            onPress={() => onPressReplyQuote(message.replyTo!.messageId)}
          >
            <View
              style={[
                styles.replyAccentBar,
                { backgroundColor: colors.accent.primary },
              ]}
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
                    color: replySenderColor,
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
                    color: secondaryMetaColor,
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
                onLoad={() => {
                  console.info('[MEDIA RENDER] Image loaded', {
                    messageId,
                    mediaUrl: resolvedMedia,
                    fileName: message.fileName,
                    mimeType: message.mimeType,
                  });
                }}
                onError={(event) => {
                  console.error('[MEDIA RENDER] Image failed to load', {
                    messageId,
                    mediaUrl: resolvedMedia,
                    fileName: message.fileName,
                    mimeType: message.mimeType,
                    error: event.error,
                  });
                }}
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
            {isVideo ? (
              <Pressable
                style={[
                  styles.videoStage,
                  {
                    borderRadius: radius.md,
                    borderColor: replyBoxBorder,
                  },
                ]}
                onPress={handleOpenFile}
                onLongPress={handleLongPress}
                delayLongPress={280}
              >
                <View style={styles.videoPlayCircle}>
                  {message.isUploading ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Play
                      size={22}
                      color="#FFFFFF"
                      fill="#FFFFFF"
                      style={{ marginLeft: 2 }}
                    />
                  )}
                </View>

                <View style={styles.videoBadge}>
                  <Film size={12} color="#FFFFFF" />
                  <Text
                    style={[
                      typography.micro,
                      { color: '#FFFFFF', fontWeight: '600' },
                    ]}
                    numberOfLines={1}
                  >
                    VIDEO
                    {message.fileSize
                      ? ` • ${formatFileSize(message.fileSize)}`
                      : ''}
                  </Text>
                </View>
              </Pressable>
            ) : (
              <Pressable
                style={[
                  styles.fileCard,
                  {
                    borderRadius: radius.md,
                    padding: spacing.sm,
                    gap: spacing.sm + 2,
                    backgroundColor: replyBoxBg,
                    borderColor: replyBoxBorder,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
                onPress={handleOpenFile}
                onLongPress={handleLongPress}
                delayLongPress={280}
              >
                <View
                  style={[
                    styles.fileIconBox,
                    {
                      borderRadius: radius.sm + 2,
                      backgroundColor: colors.accent.primary,
                    },
                  ]}
                >
                  {message.isUploading ? (
                    <ActivityIndicator size="small" color={colors.text.onAccent} />
                  ) : (
                    <FileText size={20} color={colors.text.onAccent} />
                  )}
                </View>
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
                    {message.fileSize
                      ? ` • ${formatFileSize(message.fileSize)}`
                      : ''}
                  </Text>
                </View>
                <ExternalLink size={16} color={secondaryMetaColor} />
              </Pressable>
            )}
            {isVideo && message.fileName ? (
              <Text
                style={[
                  typography.caption,
                  {
                    color: secondaryMetaColor,
                    marginTop: spacing.xs,
                    fontWeight: '500',
                  },
                ]}
                numberOfLines={1}
              >
                {message.fileName}
              </Text>
            ) : null}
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

        {/* Time + Checkmarks neatly aligned bottom-right inside both sent and received bubbles */}
        <View style={[styles.messageMeta, { marginTop: spacing.xs }]}>
          {isMine && message.uploadFailed ? (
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
          {isMine ? (
            <View style={styles.statusIndicator}>
              {message.isUploading ||
              (!message.uploadFailed && messageId.startsWith('temp-')) ? (
                <Clock size={12} color={secondaryMetaColor} />
              ) : (
                renderStatusTick(message.status)
              )}
            </View>
          ) : null}
        </View>
      </>
    );

    const renderReactionsRow = (alignRight: boolean) => {
      if (groupedReactions.length === 0) return null;
      return (
        <View
          style={[
            styles.reactionsContainer,
            alignRight ? styles.reactionsMine : styles.reactionsOther,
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
      );
    };

    return (
      <Animated.View
        entering={FadeInDown.duration(200).delay(Math.min(index * 16, 120))}
        style={[
          styles.outerWrapper,
          isMine ? styles.outerMine : styles.outerOther,
          { marginBottom: spacing.sm + 2 },
        ]}
      >
        <Pressable onLongPress={handleLongPress} delayLongPress={280}>
          <View
            style={[
              styles.bubbleInner,
              bubbleRadiusStyle,
              shadows.soft,
              {
                backgroundColor: isMine
                  ? colors.bubble.sent
                  : colors.bubble.received,
                borderWidth: isHighlighted ? 2 : 1,
                borderColor: isHighlighted
                  ? colors.accent.bright
                  : isMine
                    ? colors.bubble.sentBorder
                    : colors.bubble.receivedBorder,
                paddingHorizontal: spacing.md,
                paddingTop: spacing.sm + 1,
                paddingBottom: spacing.xs + 3,
              },
            ]}
          >
            {renderBubbleBody()}
          </View>
        </Pressable>

        {renderReactionsRow(isMine)}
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
  videoStage: {
    width: 224,
    height: 148,
    backgroundColor: '#111B21',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  videoPlayCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(7, 94, 84, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoBadge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(11, 20, 26, 0.78)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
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
  statusIndicator: {
    marginLeft: 4,
  },
  reactionsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  reactionsMine: {
    alignSelf: 'flex-end',
    marginTop: 4,
    marginRight: 4,
  },
  reactionsOther: {
    alignSelf: 'flex-start',
    marginTop: 4,
    marginLeft: 4,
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
