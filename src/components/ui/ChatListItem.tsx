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
  selectionMode?: boolean;
  isSelected?: boolean;
  onPress: (user: UserItem) => void;
  onToggleSelect?: (userId: string) => void;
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
    selectionMode = false,
    isSelected = false,
    onPress,
    onToggleSelect,
    onLongPress,
    onArchive,
    onDelete,
  }) => {
    const { colors, radius, spacing, typography } = useAuroraTheme();
    const translateX = useSharedValue(0);
    const pressScale = useSharedValue(1);

    const unreadCount = conversation?.unreadCount || 0;
    const timeDisplay = formatMessageTime(conversation?.lastMessageAt);

    const triggerHaptic = () => {
      Haptics.selectionAsync().catch(() => {});
    };

    const panGesture = Gesture.Pan()
      .enabled(!selectionMode)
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
    }));

    const actionsRevealStyle = useAnimatedStyle(() => {
      const progress = Math.min(1, Math.abs(translateX.value) / ACTION_WIDTH);
      return {
        opacity: progress,
        transform: [{ scale: 0.9 + progress * 0.1 }],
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
            <Archive size={17} color={colors.icon.accent} />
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
                if (selectionMode) {
                  Haptics.selectionAsync().catch(() => {});
                  onToggleSelect?.(user._id);
                  return;
                }
                if (translateX.value < -10) {
                  closeSwipe();
                  return;
                }
                onPress(user);
              }}
              onLongPress={() => {
                if (selectionMode) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                  () => {},
                );
                onLongPress?.(user);
              }}
              onPressIn={() => {
                pressScale.value = withSpring(0.985, {
                  damping: 20,
                  stiffness: 340,
                });
              }}
              onPressOut={() => {
                pressScale.value = withSpring(1, {
                  damping: 20,
                  stiffness: 340,
                });
              }}
              style={({ pressed }) => [
                styles.rowCard,
                {
                  backgroundColor:
                    selectionMode && isSelected
                      ? colors.accent.primarySoft
                      : pressed
                        ? colors.bg.tertiary
                        : colors.bg.primary,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: 11,
                  gap: spacing.md,
                },
              ]}
            >
              {selectionMode ? (
                <View
                  style={[
                    styles.selectCircle,
                    {
                      borderRadius: radius.full,
                      borderColor: isSelected
                        ? colors.accent.primary
                        : colors.border.medium,
                      backgroundColor: isSelected
                        ? colors.accent.primary
                        : 'transparent',
                    },
                  ]}
                >
                  {isSelected ? (
                    <Check size={14} strokeWidth={2.8} color="#FFFFFF" />
                  ) : null}
                </View>
              ) : null}

              <Avatar
                name={user.name}
                avatarUrl={user.avatarUrl}
                size={56}
                isOnline={Boolean(user.isOnline)}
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
                              ? colors.accent.bright
                              : colors.text.secondary,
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
                            color: colors.accent.bright,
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
                              size={15}
                              strokeWidth={2.2}
                              color={colors.tick.read}
                            />
                          ) : conversation.lastMessageStatus === 'delivered' ? (
                            <CheckCheck size={15} color={colors.icon.muted} />
                          ) : (
                            <Check size={15} color={colors.icon.muted} />
                          )
                        ) : null}
                        <Text
                          style={[
                            typography.caption,
                            {
                              color:
                                unreadCount > 0
                                  ? colors.text.primary
                                  : colors.text.secondary,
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

                  <View style={[styles.trailingBadges, { gap: spacing.xs + 2 }]}>
                    {isMuted ? (
                      <BellOff size={14} color={colors.icon.muted} />
                    ) : null}
                    {isPinned ? (
                      <Pin size={14} color={colors.icon.secondary} />
                    ) : null}
                    {unreadCount > 0 ? (
                      <Badge count={unreadCount} size="sm" />
                    ) : null}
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
              marginLeft: selectionMode ? 116 : 84,
              marginRight: 0,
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
  selectCircle: {
    width: 24,
    height: 24,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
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
