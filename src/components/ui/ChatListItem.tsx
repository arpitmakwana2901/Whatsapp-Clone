import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Archive,
  BellOff,
  Check,
  CheckCheck,
  Pin,
  Star,
  Trash2,
} from 'lucide-react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { useAuroraTheme } from '@/theme';
import { ConversationSummary } from '@/services/messageService';
import { UserItem } from '@/services/userService';
import { formatMessageTime } from '@/utils/formatters';
import { Avatar } from './Avatar';
import { Badge } from './Badge';

interface ChatListItemProps {
  user: UserItem;
  conversation?: ConversationSummary;
  isTyping: boolean;
  isPinned: boolean;
  isMuted: boolean;
  isFavorite: boolean;
  onPress: (user: UserItem) => void;
  onLongPress?: (user: UserItem) => void;
  onArchive: (userId: string) => void;
  onDelete: (userId: string) => void;
}

const ACTION_WIDTH = 132;

export const ChatListItem: React.FC<ChatListItemProps> = React.memo(
  ({
    user,
    conversation,
    isTyping,
    isPinned,
    isMuted,
    isFavorite,
    onPress,
    onLongPress,
    onArchive,
    onDelete,
  }) => {
    const { colors, isDark, radius, spacing, typography } = useAuroraTheme();
    const translateX = useSharedValue(0);
    const pressScale = useSharedValue(1);
    const pressOpacity = useSharedValue(1);

    const unreadCount = conversation?.unreadCount || 0;
    const timeDisplay = formatMessageTime(conversation?.lastMessageAt);

    const triggerHaptic = () => {
      Haptics.selectionAsync().catch(() => {});
    };

    const panGesture = Gesture.Pan()
      .activeOffsetX([-14, 14])
      .failOffsetY([-12, 12])
      .onUpdate((event) => {
        const nextX = Math.max(-ACTION_WIDTH, Math.min(0, event.translationX));
        translateX.value = nextX;
      })
      .onEnd((event) => {
        if (event.translationX < -ACTION_WIDTH * 0.45) {
          translateX.value = withSpring(-ACTION_WIDTH, {
            damping: 20,
            stiffness: 240,
          });
          runOnJS(triggerHaptic)();
        } else {
          translateX.value = withSpring(0, { damping: 20, stiffness: 240 });
        }
      });

    const rowAnimatedStyle = useAnimatedStyle(() => ({
      transform: [
        { translateX: translateX.value },
        { scale: pressScale.value },
      ],
      opacity: pressOpacity.value,
    }));

    const actionsRevealStyle = useAnimatedStyle(() => {
      const progress = Math.min(1, Math.abs(translateX.value) / ACTION_WIDTH);
      return {
        opacity: progress,
        transform: [{ scale: 0.88 + progress * 0.12 }],
      };
    });

    const closeSwipe = () => {
      translateX.value = withSpring(0, { damping: 20, stiffness: 240 });
    };

    const handleArchive = () => {
      closeSwipe();
      onArchive(user._id);
    };

    const handleDelete = () => {
      closeSwipe();
      onDelete(user._id);
    };

    return (
      <View style={styles.outerWrap}>
        {/* Revealed Swipe-Left Actions */}
        <Animated.View
          style={[
            styles.actionsContainer,
            { right: spacing.lg, gap: spacing.xs + 2 },
            actionsRevealStyle,
          ]}
        >
          <Pressable
            onPress={handleArchive}
            style={[
              styles.swipeActionBtn,
              {
                backgroundColor: colors.accent.primarySoft,
                borderRadius: radius.md,
              },
            ]}
            accessibilityLabel="Archive chat"
          >
            <Archive size={17} color={colors.accent.primary} />
            <Text
              style={[
                typography.micro,
                { color: colors.accent.primary, marginTop: 2 },
              ]}
            >
              Archive
            </Text>
          </Pressable>

          <Pressable
            onPress={handleDelete}
            style={[
              styles.swipeActionBtn,
              {
                backgroundColor: colors.status.errorSoft,
                borderRadius: radius.md,
              },
            ]}
            accessibilityLabel="Delete chat"
          >
            <Trash2 size={17} color={colors.status.error} />
            <Text
              style={[
                typography.micro,
                { color: colors.status.error, marginTop: 2 },
              ]}
            >
              Delete
            </Text>
          </Pressable>
        </Animated.View>

        <GestureDetector gesture={panGesture}>
          <Animated.View style={rowAnimatedStyle}>
            <Pressable
              onPress={() => {
                if (translateX.value < -10) {
                  closeSwipe();
                  return;
                }
                onPress(user);
              }}
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                  () => {},
                );
                onLongPress?.(user);
              }}
              onPressIn={() => {
                pressScale.value = withSpring(0.97, {
                  damping: 18,
                  stiffness: 320,
                });
                pressOpacity.value = withSpring(0.9, {
                  damping: 18,
                  stiffness: 320,
                });
              }}
              onPressOut={() => {
                pressScale.value = withSpring(1, {
                  damping: 18,
                  stiffness: 320,
                });
                pressOpacity.value = withSpring(1, {
                  damping: 18,
                  stiffness: 320,
                });
              }}
              style={[
                styles.rowCard,
                {
                  backgroundColor: isDark
                    ? unreadCount > 0
                      ? 'rgba(108, 92, 231, 0.08)'
                      : 'transparent'
                    : unreadCount > 0
                    ? '#EFF2FA'
                    : colors.bg.primary,
                  paddingHorizontal: spacing.xl,
                  paddingVertical: spacing.md + 3,
                  gap: spacing.md + 2,
                },
              ]}
            >
              <Avatar
                name={user.name}
                avatarUrl={user.avatarUrl}
                size={54}
                isOnline={Boolean(user.isOnline)}
                hasUnreadRing={unreadCount > 0}
              />

              <View style={styles.contentCol}>
                <View style={styles.topLine}>
                  <View style={[styles.nameGroup, { gap: spacing.xs }]}>
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.text.primary, flexShrink: 1 },
                      ]}
                      numberOfLines={1}
                    >
                      {user.name}
                    </Text>
                    {isFavorite ? (
                      <Star
                        size={12}
                        color={colors.status.warning}
                        fill={colors.status.warning}
                      />
                    ) : null}
                  </View>

                  {timeDisplay ? (
                    <Text
                      style={[
                        typography.micro,
                        {
                          color:
                            unreadCount > 0
                              ? colors.accent.secondary
                              : colors.text.muted,
                          fontWeight: unreadCount > 0 ? '700' : '500',
                        },
                      ]}
                    >
                      {timeDisplay}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.bottomLine, { marginTop: 3 }]}>
                  <View style={[styles.previewRow, { gap: spacing.xs }]}>
                    {isTyping ? (
                      <Text
                        style={[
                          typography.caption,
                          {
                            color: colors.accent.secondary,
                            fontStyle: 'italic',
                            fontWeight: '600',
                          },
                        ]}
                        numberOfLines={1}
                      >
                        typing...
                      </Text>
                    ) : conversation?.lastMessage ? (
                      <>
                        {conversation.isOutgoing ? (
                          conversation.lastMessageStatus === 'seen' ? (
                            <CheckCheck
                              size={14}
                              strokeWidth={2.4}
                              color="#38BDF8"
                            />
                          ) : conversation.lastMessageStatus === 'delivered' ? (
                            <CheckCheck size={14} color={colors.text.muted} />
                          ) : (
                            <Check size={14} color={colors.text.muted} />
                          )
                        ) : null}
                        <Text
                          style={[
                            typography.caption,
                            {
                              color:
                                unreadCount > 0
                                  ? colors.text.primary
                                  : colors.text.muted,
                              fontWeight: unreadCount > 0 ? '600' : '400',
                              flex: 1,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {conversation.lastMessage}
                        </Text>
                      </>
                    ) : (
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.text.muted, flex: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {user.userId ? `@${user.userId}` : user.email}
                      </Text>
                    )}
                  </View>

                  <View style={[styles.trailingBadges, { gap: spacing.xs }]}>
                    {unreadCount > 0 ? (
                      <Badge count={unreadCount} />
                    ) : (
                      <>
                        {isMuted ? (
                          <BellOff size={13} color={colors.text.muted} />
                        ) : null}
                        {isPinned ? (
                          <Pin size={13} color={colors.accent.primary} />
                        ) : null}
                      </>
                    )}
                  </View>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        </GestureDetector>

        <View
          style={[
            styles.hairline,
            {
              backgroundColor: colors.border.subtle,
              marginLeft: 88,
              marginRight: spacing.xl,
            },
          ]}
        />
      </View>
    );
  },
);

ChatListItem.displayName = 'ChatListItem';

const styles = StyleSheet.create({
  outerWrap: {
    position: 'relative',
  },
  actionsContainer: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    width: ACTION_WIDTH - 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  swipeActionBtn: {
    width: 58,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contentCol: {
    flex: 1,
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  nameGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  trailingBadges: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
});
