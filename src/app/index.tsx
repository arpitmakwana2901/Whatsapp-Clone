// src/app/index.tsx
// Home / Chats Screen - Clean commercial messaging layout with real-time Socket.IO & unread badges

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import {
  Archive,
  ArrowLeft,
  BellOff,
  CheckCheck,
  CheckSquare,
  MessageSquarePlus,
  MoreHorizontal,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Users,
  WifiOff,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Animated, {
  Easing,
  FadeInDown,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { fetchAllUsers, UserItem } from '@/services/userService';
import {
  ConversationSummary,
  deleteSelectedChats,
  fetchConversationsSummary,
  getMessagePreviewLabel,
  markAllChatsRead,
} from '@/services/messageService';
import {
  onMessageSent,
  onMessageStatusUpdate,
  onReceiveMessage,
  onSocketConnect,
  onUserProfileUpdated,
  onUserStatus,
  onUserTyping,
} from '@/services/socketService';
import { useChatStore } from '@/store/useChatStore';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { ChatListRow } from '@/types/chat';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { ChatListItem } from '@/components/ui/ChatListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { FilterChips } from '@/components/ui/FilterChips';
import { IconButton } from '@/components/ui/IconButton';
import { SearchBar } from '@/components/ui/SearchBar';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { logUserActivity } from '@/utils/activityLogger';

export default function ChatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, radius, shadows, spacing, typography } =
    useAuroraTheme();
  const { user, token, isLoading: isAuthLoading } = useAuth();
  const plusBtnPress = useAuroraPress(0.92, 0.85);
  const moreBtnPress = useAuroraPress(0.92, 0.85);
  const aiFabPress = useAuroraPress(0.92, 0.85);
  const fabPress = useAuroraPress(0.93, 0.9);
  const showToast = useToastStore((s) => s.showToast);
  const aiExpandProgress = useSharedValue(0);

  useEffect(() => {
    aiExpandProgress.value = withRepeat(
      withSequence(
        withDelay(
          2000,
          withTiming(1, {
            duration: 700,
            easing: Easing.out(Easing.cubic),
          }),
        ),
        withDelay(
          1600,
          withTiming(0, {
            duration: 700,
            easing: Easing.inOut(Easing.cubic),
          }),
        ),
      ),
      -1,
      false,
    );

    return () => {
      cancelAnimation(aiExpandProgress);
    };
  }, [aiExpandProgress]);

  const aiPillAnimatedStyle = useAnimatedStyle(() => ({
    width: interpolate(aiExpandProgress.value, [0, 1], [46, 170]),
  }));

  const aiTextAnimatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(aiExpandProgress.value, [0.15, 0.75, 1], [0, 0.9, 1]),
    transform: [
      {
        translateX: interpolate(aiExpandProgress.value, [0, 1], [24, 0]),
      },
    ],
  }));

  const {
    activeFilter,
    searchQuery,
    pinnedIds,
    archivedIds,
    mutedIds,
    favoriteIds,
    hiddenIds,
    setActiveFilter,
    setSearchQuery,
    setTotalUnreadCount,
    togglePin,
    toggleArchive,
    toggleMute,
    toggleFavorite,
    hideChat,
    hideChats,
    restoreHiddenChat,
  } = useChatStore();

  const [users, setUsers] = useState<UserItem[]>([]);
  const [conversationsMap, setConversationsMap] = useState<
    Record<string, ConversationSummary>
  >({});
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [quickActionUser, setQuickActionUser] = useState<UserItem | null>(null);
  const [groupNotice, setGroupNotice] = useState<string | null>(null);

  const [isNewChatModalVisible, setIsNewChatModalVisible] =
    useState<boolean>(false);
  const [newChatSearchQuery, setNewChatSearchQuery] = useState<string>('');
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState<boolean>(false);
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false);
  const [selectedChatIds, setSelectedChatIds] = useState<string[]>([]);
  const [isDeleteConfirmVisible, setIsDeleteConfirmVisible] =
    useState<boolean>(false);
  const [isBulkActionLoading, setIsBulkActionLoading] =
    useState<boolean>(false);

  const currentUserId = user?.id;
  const currentUserEmail = user?.email;

  const loadData = useCallback(async () => {
    setErrorMessage('');
    logUserActivity(
      'SYSTEM',
      'Fetching users and conversations summary from backend...',
    );
    try {
      const [usersResponse, convResponse] = await Promise.all([
        fetchAllUsers(token),
        fetchConversationsSummary(token),
      ]);

      if (usersResponse.success && Array.isArray(usersResponse.data)) {
        const filteredUsers = usersResponse.data.filter((item) => {
          const isSameId = currentUserId && item._id === currentUserId;
          const isSameEmail =
            Boolean(currentUserEmail && item.email) &&
            item.email?.toLowerCase() === currentUserEmail!.toLowerCase();
          return !isSameId && !isSameEmail;
        });

        logUserActivity(
          'SYSTEM',
          'Users and conversations loaded successfully',
          {
            totalRegistered: usersResponse.data.length,
            availableContactsCount: filteredUsers.length,
          },
        );
        setUsers(filteredUsers);
      } else {
        const fetchErr =
          usersResponse.message || 'Failed to fetch registered users.';
        logUserActivity('ERROR', 'Failed to fetch registered users', {
          error: fetchErr,
        });
        setErrorMessage(fetchErr);
      }

      if (convResponse.success && Array.isArray(convResponse.data)) {
        const summaryMap: Record<string, ConversationSummary> = {};
        for (const conv of convResponse.data) {
          summaryMap[conv.contactId] = conv;
        }
        setConversationsMap(summaryMap);
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : undefined;
      const netErr = 'Network error. Could not connect to the backend server.';
      logUserActivity('ERROR', netErr, { error: errMsg });
      setErrorMessage(netErr);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, currentUserId, currentUserEmail]);

  useEffect(() => {
    if (token) {
      logUserActivity('NAV', 'Viewing Chats tab (Home)', {
        currentUser: user?.email,
      });
    }
  }, [token, user?.email]);

  useFocusEffect(
    useCallback(() => {
      if (token) {
        loadData();
      }
    }, [loadData, token]),
  );

  useEffect(() => {
    if (!token) return;
    const unsubscribeConnect = onSocketConnect(() => {
      loadData();
    });
    return () => {
      unsubscribeConnect();
    };
  }, [loadData, token]);

  useEffect(() => {
    if (!token) return;

    const unsubscribe = onUserStatus((statusData) => {
      setUsers((prevUsers) =>
        prevUsers.map((u) =>
          u._id === statusData.userId
            ? {
                ...u,
                isOnline: statusData.isOnline,
                lastSeen: statusData.lastSeen || u.lastSeen,
              }
            : u,
        ),
      );
    });

    const unsubscribeProfile = onUserProfileUpdated((profile) => {
      setUsers((prevUsers) =>
        prevUsers.map((u) =>
          u._id === profile.userId
            ? {
                ...u,
                name: profile.fullName || profile.name || u.name,
                fullName: profile.fullName || u.fullName,
                avatarUrl: profile.avatarUrl,
                about: profile.about,
                showLastSeen: profile.showLastSeen,
                isOnline: profile.isOnline,
                lastSeen: profile.lastSeen,
              }
            : u,
        ),
      );
    });

    return () => {
      unsubscribe();
      unsubscribeProfile();
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;

    const unsubscribeTyping = onUserTyping((data) => {
      setTypingUsers((prev) => ({
        ...prev,
        [data.senderId]: data.isTyping,
      }));
    });

    return () => {
      unsubscribeTyping();
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;

    const unsubscribeReceive = onReceiveMessage((message) => {
      const senderId = message.senderId;
      restoreHiddenChat(senderId);
      setConversationsMap((prev) => {
        const existing = prev[senderId];
        return {
          ...prev,
          [senderId]: {
            contactId: senderId,
            lastMessageId: message._id || message.id,
            unreadCount: (existing?.unreadCount || 0) + 1,
            lastMessage: getMessagePreviewLabel(message),
            lastMessageAt: message.createdAt,
            lastMessageStatus: 'delivered',
            isOutgoing: false,
          },
        };
      });
    });

    const unsubscribeSent = onMessageSent((savedMsg) => {
      if (currentUserId && savedMsg.senderId !== currentUserId) return;
      const targetId = savedMsg.receiverId;
      if (!targetId) return;

      restoreHiddenChat(targetId);
      setConversationsMap((prev) => ({
        ...prev,
        [targetId]: {
          contactId: targetId,
          lastMessageId: savedMsg._id || savedMsg.id,
          unreadCount: 0,
          lastMessage: getMessagePreviewLabel(savedMsg),
          lastMessageAt: savedMsg.createdAt,
          lastMessageStatus: savedMsg.status || 'sent',
          isOutgoing: true,
        },
      }));
    });

    const unsubscribeStatus = onMessageStatusUpdate((update) => {
      if (update.senderId && currentUserId && update.senderId !== currentUserId) {
        return;
      }

      const targetId = update.receiverId;
      if (
        !targetId ||
        (update.status !== 'delivered' && update.status !== 'seen')
      ) {
        return;
      }

      setConversationsMap((prev) => {
        const existing = prev[targetId];
        if (!existing || !existing.isOutgoing) return prev;

        if (
          existing.lastMessageId &&
          update.messageId &&
          update.messageId !== existing.lastMessageId
        ) {
          return prev;
        }
        if (
          existing.lastMessageId &&
          Array.isArray(update.messageIds) &&
          update.messageIds.length > 0 &&
          !update.messageIds.includes(existing.lastMessageId)
        ) {
          return prev;
        }

        if (
          existing.lastMessageStatus === 'seen' &&
          update.status === 'delivered'
        ) {
          return prev;
        }

        logUserActivity('CHAT', `[TICK] Updated chat list tick for contact=${targetId} -> "${update.status}"`, {
          lastMessageId: existing.lastMessageId || null,
        });
        return {
          ...prev,
          [targetId]: {
            ...existing,
            lastMessageStatus: update.status,
          },
        };
      });
    });

    return () => {
      unsubscribeReceive();
      unsubscribeSent();
      unsubscribeStatus();
    };
  }, [currentUserId, restoreHiddenChat, token]);

  // Sync unread count to the Chats tab badge
  useEffect(() => {
    let unreadChats = 0;
    for (const u of users) {
      if (hiddenIds.includes(u._id) || archivedIds.includes(u._id)) continue;
      if ((conversationsMap[u._id]?.unreadCount || 0) > 0) {
        unreadChats += 1;
      }
    }
    setTotalUnreadCount(unreadChats);
  }, [archivedIds, conversationsMap, hiddenIds, setTotalUnreadCount, users]);

  const handleRefresh = () => {
    logUserActivity('INTERACTION', 'User pulled to refresh contact list');
    setRefreshing(true);
    loadData();
  };

  const handleOpenChat = useCallback(
    (selectedUser: UserItem) => {
      logUserActivity(
        'INTERACTION',
        `User opened chat with "${selectedUser.name}"`,
        {
          contactId: selectedUser._id,
          name: selectedUser.name,
          email: selectedUser.email,
        },
      );

      restoreHiddenChat(selectedUser._id);

      setConversationsMap((prev) => {
        const existing = prev[selectedUser._id];
        if (!existing || existing.unreadCount === 0) return prev;
        return {
          ...prev,
          [selectedUser._id]: {
            ...existing,
            unreadCount: 0,
          },
        };
      });

      setIsNewChatModalVisible(false);

      router.push({
        pathname: '/chat' as any,
        params: {
          userId: selectedUser._id,
          userName: selectedUser.name,
          userEmail: selectedUser.email,
          userAvatar: selectedUser.avatarUrl || '',
          userAbout: selectedUser.about || '',
          userHandle: selectedUser.userId || '',
        },
      });
    },
    [restoreHiddenChat, router],
  );

  const listRows = useMemo<ChatListRow[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const visibleUsers = users.filter((u) => {
      if (hiddenIds.includes(u._id) || archivedIds.includes(u._id)) {
        return false;
      }

      if (q) {
        const conv = conversationsMap[u._id];
        const matchName = u.name?.toLowerCase().includes(q);
        const matchHandle = u.userId?.toLowerCase().includes(q);
        const matchEmail = u.email?.toLowerCase().includes(q);
        const matchMsg = conv?.lastMessage?.toLowerCase().includes(q);
        if (!matchName && !matchHandle && !matchEmail && !matchMsg) {
          return false;
        }
      }

      if (activeFilter === 'Unread') {
        return (conversationsMap[u._id]?.unreadCount || 0) > 0;
      }
      if (activeFilter === 'Favourites') {
        return favoriteIds.includes(u._id);
      }
      if (activeFilter === 'Groups') {
        return false;
      }
      return true;
    });

    const sorted = [...visibleUsers].sort((a, b) => {
      const aTime = conversationsMap[a._id]?.lastMessageAt
        ? new Date(conversationsMap[a._id].lastMessageAt!).getTime()
        : 0;
      const bTime = conversationsMap[b._id]?.lastMessageAt
        ? new Date(conversationsMap[b._id].lastMessageAt!).getTime()
        : 0;
      return bTime - aTime;
    });

    const pinnedList = sorted.filter((u) => pinnedIds.includes(u._id));
    const recentList = sorted.filter((u) => !pinnedIds.includes(u._id));

    const rows: ChatListRow[] = [];

    if (pinnedList.length > 0) {
      rows.push({
        type: 'header',
        id: 'header-pinned',
        title: 'PINNED',
        count: pinnedList.length,
      });
      for (const u of pinnedList) {
        rows.push({
          type: 'chat',
          id: `chat-${u._id}`,
          user: u,
          conversation: conversationsMap[u._id],
          isTyping: Boolean(typingUsers[u._id]),
          isPinned: true,
          isMuted: mutedIds.includes(u._id),
          isFavorite: favoriteIds.includes(u._id),
          isArchived: false,
        });
      }
    }

    if (recentList.length > 0) {
      if (pinnedList.length > 0) {
        rows.push({
          type: 'header',
          id: 'header-recent',
          title: 'ALL CHATS',
          count: recentList.length,
        });
      }
      for (const u of recentList) {
        rows.push({
          type: 'chat',
          id: `chat-${u._id}`,
          user: u,
          conversation: conversationsMap[u._id],
          isTyping: Boolean(typingUsers[u._id]),
          isPinned: false,
          isMuted: mutedIds.includes(u._id),
          isFavorite: favoriteIds.includes(u._id),
          isArchived: false,
        });
      }
    }

    return rows;
  }, [
    activeFilter,
    archivedIds,
    conversationsMap,
    favoriteIds,
    hiddenIds,
    mutedIds,
    pinnedIds,
    searchQuery,
    typingUsers,
    users,
  ]);

  const filteredDirectoryUsers = useMemo(() => {
    const q = newChatSearchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => {
      const nameMatch =
        u.name?.toLowerCase().includes(q) ||
        u.fullName?.toLowerCase().includes(q);
      const userIdMatch = u.userId?.toLowerCase().includes(q);
      const emailMatch = u.email?.toLowerCase().includes(q);
      return Boolean(nameMatch || userIdMatch || emailMatch);
    });
  }, [users, newChatSearchQuery]);

  const handleArchiveChat = useCallback(
    (chatId: string) => {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      toggleArchive(chatId);
    },
    [toggleArchive],
  );

  const handleDeleteChat = useCallback(
    (chatId: string) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
      hideChat(chatId);
    },
    [hideChat],
  );

  const visibleChatUserIds = useMemo(
    () =>
      listRows
        .filter(
          (row): row is Extract<ChatListRow, { type: 'chat' }> =>
            row.type === 'chat',
        )
        .map((row) => row.user._id),
    [listRows],
  );

  const handleToggleSelectChat = useCallback((chatId: string) => {
    setSelectedChatIds((prev) =>
      prev.includes(chatId)
        ? prev.filter((id) => id !== chatId)
        : [...prev, chatId],
    );
  }, []);

  const handleExitSelectionMode = useCallback(() => {
    setIsSelectionMode(false);
    setSelectedChatIds([]);
    setIsDeleteConfirmVisible(false);
  }, []);

  const handleSelectAllChats = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setIsHeaderMenuOpen(false);
    if (visibleChatUserIds.length === 0) {
      showToast({
        title: 'No chats available',
        subtitle: 'There are no chats to select.',
        variant: 'info',
      });
      return;
    }
    setIsSelectionMode(true);
    setSelectedChatIds(visibleChatUserIds);
  }, [showToast, visibleChatUserIds]);

  const handleReadAllChats = useCallback(async () => {
    Haptics.selectionAsync().catch(() => {});
    setIsHeaderMenuOpen(false);
    const res = await markAllChatsRead(token);
    if (res.success) {
      setConversationsMap((prev) => {
        const next: Record<string, ConversationSummary> = {};
        for (const [k, conv] of Object.entries(prev)) {
          next[k] = { ...conv, unreadCount: 0 };
        }
        return next;
      });
      setTotalUnreadCount(0);
      showToast({
        title: 'All chats marked as read',
        variant: 'success',
      });
    } else {
      showToast({
        title: 'Could not mark all read',
        subtitle: res.message,
        variant: 'error',
      });
    }
  }, [setTotalUnreadCount, showToast, token]);

  const handleConfirmDeleteSelectedChats = useCallback(async () => {
    if (selectedChatIds.length === 0 || isBulkActionLoading) return;
    setIsBulkActionLoading(true);
    const idsToDelete = [...selectedChatIds];
    try {
      const res = await deleteSelectedChats(idsToDelete, token);
      if (res.success) {
        setConversationsMap((prev) => {
          const next = { ...prev };
          for (const id of idsToDelete) {
            delete next[id];
          }
          return next;
        });
        hideChats(idsToDelete);
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
        showToast({
          title: 'Chats deleted',
          subtitle: `${idsToDelete.length} ${idsToDelete.length === 1 ? 'chat' : 'chats'} deleted successfully.`,
          variant: 'success',
        });
        handleExitSelectionMode();
      } else {
        showToast({
          title: 'Delete failed',
          subtitle: res.message,
          variant: 'error',
        });
      }
    } finally {
      setIsBulkActionLoading(false);
    }
  }, [
    handleExitSelectionMode,
    hideChats,
    isBulkActionLoading,
    selectedChatIds,
    showToast,
    token,
  ]);

  const renderChatRow = useCallback(
    ({ item }: { item: ChatListRow }) => {
      if (item.type === 'header') {
        return (
          <View
            style={[
              styles.sectionHeader,
              {
                backgroundColor: colors.bg.primary,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <Text
              style={[
                typography.micro,
                {
                  color: colors.text.secondary,
                  letterSpacing: 1.1,
                  fontWeight: '700',
                },
              ]}
            >
              {item.title}
            </Text>
            <Text style={[typography.micro, { color: colors.text.muted }]}>
              {item.count}
            </Text>
          </View>
        );
      }

      return (
        <ChatListItem
          user={item.user}
          conversation={item.conversation}
          isTyping={item.isTyping}
          isPinned={item.isPinned}
          isMuted={item.isMuted}
          isFavorite={item.isFavorite}
          selectionMode={isSelectionMode}
          isSelected={selectedChatIds.includes(item.user._id)}
          onPress={handleOpenChat}
          onToggleSelect={handleToggleSelectChat}
          onLongPress={(u) => setQuickActionUser(u)}
          onArchive={handleArchiveChat}
          onDelete={handleDeleteChat}
        />
      );
    },
    [
      colors.bg.primary,
      colors.text.muted,
      colors.text.secondary,
      handleArchiveChat,
      handleDeleteChat,
      handleOpenChat,
      handleToggleSelectChat,
      isSelectionMode,
      selectedChatIds,
      spacing.lg,
      spacing.sm,
      typography.micro,
    ],
  );

  if (isAuthLoading) {
    return null;
  }

  if (!token) {
    return <Redirect href={'/register' as any} />;
  }

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      {/* Clean Apple WhatsApp Style Header (Left 3-dot menu, Right green + button, TAVRA title below) */}
      <View
        style={[
          styles.headerBar,
          {
            backgroundColor: colors.bg.primary,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.xs,
          },
        ]}
      >
        <View style={styles.brandGroup}>
          {isSelectionMode ? (
            <Pressable
              onPress={handleExitSelectionMode}
              hitSlop={8}
              style={({ pressed }) => [
                styles.headerTextBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: isDark ? colors.text.primary : colors.accent.primary },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
          ) : (
            <Animated.View style={moreBtnPress.animatedStyle}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setIsHeaderMenuOpen(true);
                }}
                onPressIn={moreBtnPress.onPressIn}
                onPressOut={moreBtnPress.onPressOut}
                hitSlop={8}
                accessibilityLabel="Chat options menu"
                accessibilityRole="button"
                style={[
                  styles.headerIconBtn,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <MoreHorizontal
                  size={20}
                  color={colors.icon.primary}
                  strokeWidth={2.2}
                />
              </Pressable>
            </Animated.View>
          )}
        </View>

        <View style={styles.headerActions}>
          {isSelectionMode ? (
            <Pressable
              onPress={() => {
                if (selectedChatIds.length === visibleChatUserIds.length) {
                  setSelectedChatIds([]);
                } else {
                  setSelectedChatIds(visibleChatUserIds);
                }
              }}
              hitSlop={8}
              style={({ pressed }) => [
                styles.headerTextBtn,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: isDark ? colors.text.primary : colors.accent.primary,
                    fontWeight: '700',
                  },
                ]}
              >
                {selectedChatIds.length === visibleChatUserIds.length
                  ? 'Deselect All'
                  : 'Select All'}
              </Text>
            </Pressable>
          ) : (
            <Animated.View style={plusBtnPress.animatedStyle}>
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  logUserActivity('NAV', 'Tapped header add contact button');
                  router.push('/contacts' as any);
                }}
                onPressIn={plusBtnPress.onPressIn}
                onPressOut={plusBtnPress.onPressOut}
                hitSlop={8}
                accessibilityLabel="Open contacts"
                accessibilityRole="button"
                style={[
                  styles.headerIconBtn,
                  {
                    backgroundColor: colors.accent.primary,
                    borderRadius: radius.full,
                    width: 32,
                    height: 32,
                  },
                ]}
              >
                <Plus size={19} color="#FFFFFF" strokeWidth={2.5} />
              </Pressable>
            </Animated.View>
          )}
        </View>
      </View>

      {/* Large Title Below Header */}
      <View
        style={{
          backgroundColor: colors.bg.primary,
          paddingHorizontal: spacing.lg,
          paddingTop: 2,
          paddingBottom: spacing.xs + 2,
        }}
      >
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
          {isSelectionMode
            ? `${selectedChatIds.length} Selected`
            : activeFilter}
        </Text>
      </View>

      {/* Search + Filter Bar Container */}
      <View
        style={[
          styles.searchSection,
          {
            backgroundColor: colors.bg.primary,
            borderBottomColor: colors.border.subtle,
            paddingBottom: spacing.xs + 2,
          },
        ]}
      >
        <Animated.View
          entering={FadeInDown.duration(180)}
          style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.xs }}
        >
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search people or messages..."
          />
        </Animated.View>

        <FilterChips activeFilter={activeFilter} onSelect={setActiveFilter} />
      </View>

      {/* Main Content Area */}
      {loading ? (
        <View style={{ flex: 1, paddingTop: spacing.md }}>
          <SkeletonShimmer rows={6} />
        </View>
      ) : errorMessage && users.length === 0 ? (
        <EmptyState
          icon={<WifiOff size={28} color={colors.status.error} />}
          title="Connection issue"
          description={errorMessage}
          actionLabel="Retry"
          onAction={loadData}
        />
      ) : (
        <FlashList
          data={listRows}
          extraData={{ isSelectionMode, selectedChatIds }}
          keyExtractor={(item) => item.id}
          getItemType={(item) => item.type}
          renderItem={renderChatRow}
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, spacing.md) + 110,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[colors.accent.primary, colors.accent.bright]}
              tintColor={colors.accent.primary}
            />
          }
          ListEmptyComponent={() => (
            <EmptyState
              icon={
                <MessageSquarePlus size={28} color={colors.icon.accent} />
              }
              title={
                activeFilter === 'Groups'
                  ? 'No group chats yet'
                  : activeFilter !== 'Chats' || searchQuery.trim()
                  ? 'No matching chats'
                  : 'Start your first chat'
              }
              description={
                activeFilter === 'Groups'
                  ? 'Explore topic spaces in the Communities tab or start a direct chat.'
                  : activeFilter !== 'Chats' || searchQuery.trim()
                  ? 'Try switching filters or clearing your search query.'
                  : 'Tap the compose button below to message any registered contact.'
              }
              actionLabel={
                activeFilter !== 'Chats' || searchQuery.trim()
                  ? 'Show All Chats'
                  : 'Start New Chat'
              }
              onAction={() => {
                if (activeFilter !== 'Chats' || searchQuery.trim()) {
                  setActiveFilter('Chats');
                  setSearchQuery('');
                } else {
                  setNewChatSearchQuery('');
                  setIsNewChatModalVisible(true);
                }
              }}
            />
          )}
        />
      )}

      {/* Dual Stacked Floating Action Buttons OR Selection Delete FAB */}
      {isSelectionMode ? (
        selectedChatIds.length > 0 ? (
          <View
            pointerEvents="box-none"
            style={[
              styles.fabWrap,
              {
                bottom: Math.max(insets.bottom, 10) + 74,
                right: spacing.lg,
              },
            ]}
          >
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
                  () => {},
                );
                setIsDeleteConfirmVisible(true);
              }}
              accessibilityLabel="Delete selected chats"
              style={({ pressed }) => [
                styles.fab,
                shadows.glow,
                {
                  backgroundColor: colors.status.error,
                  borderRadius: radius.lg,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Trash2 size={23} color="#FFFFFF" />
            </Pressable>
          </View>
        ) : null
      ) : (
        <View
          pointerEvents="box-none"
          style={[
            styles.fabWrap,
            styles.fabStack,
            {
              bottom: Math.max(insets.bottom, 10) + 74,
              right: spacing.lg,
              gap: spacing.md + 2,
            },
          ]}
        >
          {/* Glowing Gradient AI Assistant Expandable Pill Button */}
          <Animated.View style={[aiFabPress.animatedStyle, styles.aiFabWrap]}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                logUserActivity('INTERACTION', 'Tapped AI Assistant button -> opening /ai-chat');
                router.push('/ai-chat' as any);
              }}
              onPressIn={aiFabPress.onPressIn}
              onPressOut={aiFabPress.onPressOut}
              accessibilityLabel="Ask Gemini AI"
              accessibilityRole="button"
            >
              <Animated.View
                style={[
                  styles.aiFabShadow,
                  shadows.glow,
                  aiPillAnimatedStyle,
                  { borderRadius: radius.full },
                ]}
              >
                <LinearGradient
                  colors={['#00D9C0', '#38BDF8', '#7C3AED']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={[styles.aiFabRing, { borderRadius: radius.full }]}
                >
                  <View
                    style={[
                      styles.aiFabInner,
                      {
                        backgroundColor: isDark ? '#121B2E' : '#FFFFFF',
                        borderRadius: radius.full,
                      },
                    ]}
                  >
                    <View style={styles.aiIconSlot}>
                      <Sparkles
                        size={20}
                        color={isDark ? colors.icon.primary : '#6366F1'}
                        strokeWidth={2.2}
                      />
                    </View>
                    <Animated.View
                      style={[styles.aiTextSlot, aiTextAnimatedStyle]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          typography.caption,
                          {
                            color: isDark ? '#E2E8F0' : '#1E293B',
                            fontWeight: '700',
                            letterSpacing: 0.1,
                          },
                        ]}
                      >
                        Ask Gemini AI
                      </Text>
                    </Animated.View>
                  </View>
                </LinearGradient>
              </Animated.View>
            </Pressable>
          </Animated.View>

          {/* Clean Emerald Floating Action Button */}
          <Animated.View style={fabPress.animatedStyle}>
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
                  () => {},
                );
                logUserActivity(
                  'INTERACTION',
                  'User pressed Floating Action Button (FAB) to start new chat',
                );
                setNewChatSearchQuery('');
                setIsNewChatModalVisible(true);
              }}
              onPressIn={fabPress.onPressIn}
              onPressOut={fabPress.onPressOut}
              accessibilityLabel="Start new chat"
              style={[
                styles.fab,
                shadows.glow,
                {
                  backgroundColor: colors.accent.primary,
                  borderRadius: radius.lg,
                },
              ]}
            >
              <MessageSquarePlus size={23} color={colors.text.onAccent} />
            </Pressable>
          </Animated.View>
        </View>
      )}

      {/* Top-Left 3-Dot Apple WhatsApp Style Menu */}
      <Modal
        visible={isHeaderMenuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsHeaderMenuOpen(false)}
      >
        <Pressable
          style={styles.menuBackdrop}
          onPress={() => setIsHeaderMenuOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.headerMenuCard,
              shadows.soft,
              {
                top: insets.top + 52,
                left: spacing.lg,
                backgroundColor: colors.bg.glassStrong,
                borderColor: colors.border.medium,
                borderRadius: radius.lg,
              },
            ]}
          >
            <Pressable
              onPress={handleSelectAllChats}
              style={({ pressed }) => [
                styles.headerMenuItem,
                {
                  borderBottomWidth: StyleSheet.hairlineWidth,
                  borderBottomColor: colors.border.subtle,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md + 1,
                  gap: spacing.md,
                  backgroundColor: pressed ? colors.bg.tertiary : 'transparent',
                },
              ]}
            >
              <CheckSquare size={18} color={colors.icon.primary} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                Select All Chats
              </Text>
            </Pressable>

            <Pressable
              onPress={handleReadAllChats}
              style={({ pressed }) => [
                styles.headerMenuItem,
                {
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.md + 1,
                  gap: spacing.md,
                  backgroundColor: pressed ? colors.bg.tertiary : 'transparent',
                },
              ]}
            >
              <CheckCheck size={18} color={colors.icon.accent} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                Read All
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Delete Selected Chats Confirmation Modal */}
      <Modal
        visible={isDeleteConfirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isBulkActionLoading) setIsDeleteConfirmVisible(false);
        }}
      >
        <Pressable
          style={styles.confirmBackdrop}
          onPress={() => {
            if (!isBulkActionLoading) setIsDeleteConfirmVisible(false);
          }}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.confirmCard,
              shadows.soft,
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
              Delete Chats?
            </Text>
            <Text style={[typography.body, { color: colors.text.secondary }]}>
              Are you sure you want to delete{' '}
              {selectedChatIds.length === visibleChatUserIds.length &&
              selectedChatIds.length > 1
                ? 'all selected chats'
                : `${selectedChatIds.length} selected ${
                    selectedChatIds.length === 1 ? 'chat' : 'chats'
                  }`}
              ?
            </Text>

            <View style={[styles.confirmActions, { gap: spacing.md, marginTop: spacing.xs }]}>
              <Pressable
                disabled={isBulkActionLoading}
                onPress={() => setIsDeleteConfirmVisible(false)}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderRadius: radius.md,
                    paddingVertical: spacing.md,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.bodySemiBold,
                    { color: colors.text.primary },
                  ]}
                >
                  No
                </Text>
              </Pressable>

              <Pressable
                disabled={isBulkActionLoading}
                onPress={handleConfirmDeleteSelectedChats}
                style={({ pressed }) => [
                  styles.confirmBtn,
                  {
                    backgroundColor: colors.status.error,
                    borderRadius: radius.md,
                    paddingVertical: spacing.md,
                    opacity: pressed || isBulkActionLoading ? 0.78 : 1,
                  },
                ]}
              >
                {isBulkActionLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: '#FFFFFF' },
                    ]}
                  >
                    Yes
                  </Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Long-Press Quick Action Sheet */}
      <Modal
        visible={Boolean(quickActionUser)}
        transparent
        animationType="fade"
        onRequestClose={() => setQuickActionUser(null)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setQuickActionUser(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.quickSheet,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingBottom: Math.max(insets.bottom, spacing.xl),
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                gap: spacing.xs,
              },
            ]}
          >
            <View
              style={[
                styles.sheetHandle,
                {
                  backgroundColor: colors.border.medium,
                  borderRadius: radius.full,
                  marginBottom: spacing.md,
                },
              ]}
            />
            <Text
              style={[
                typography.h2,
                { color: colors.text.primary, marginBottom: spacing.sm },
              ]}
            >
              {quickActionUser?.name}
            </Text>

            {quickActionUser ? (
              <>
                <Pressable
                  style={({ pressed }) => [
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                      backgroundColor: pressed
                        ? colors.bg.tertiary
                        : 'transparent',
                    },
                  ]}
                  onPress={() => {
                    togglePin(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Pin size={19} color={colors.icon.accent} />
                  <Text
                    style={[typography.body, { color: colors.text.primary }]}
                  >
                    {pinnedIds.includes(quickActionUser._id)
                      ? 'Unpin conversation'
                      : 'Pin to top'}
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                      backgroundColor: pressed
                        ? colors.bg.tertiary
                        : 'transparent',
                    },
                  ]}
                  onPress={() => {
                    toggleFavorite(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Star size={19} color={colors.status.warning} />
                  <Text
                    style={[typography.body, { color: colors.text.primary }]}
                  >
                    {favoriteIds.includes(quickActionUser._id)
                      ? 'Remove from Favorites'
                      : 'Add to Favorites'}
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                      backgroundColor: pressed
                        ? colors.bg.tertiary
                        : 'transparent',
                    },
                  ]}
                  onPress={() => {
                    toggleMute(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <BellOff size={19} color={colors.icon.secondary} />
                  <Text
                    style={[typography.body, { color: colors.text.primary }]}
                  >
                    {mutedIds.includes(quickActionUser._id)
                      ? 'Unmute notifications'
                      : 'Mute notifications'}
                  </Text>
                </Pressable>

                <Pressable
                  style={({ pressed }) => [
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                      backgroundColor: pressed
                        ? colors.bg.tertiary
                        : 'transparent',
                    },
                  ]}
                  onPress={() => {
                    toggleArchive(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Archive size={19} color={colors.icon.accentSecondary} />
                  <Text
                    style={[typography.body, { color: colors.text.primary }]}
                  >
                    Archive conversation
                  </Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full-Screen "New Chat / Contacts" Modal */}
      <Modal
        visible={isNewChatModalVisible}
        animationType="slide"
        onRequestClose={() => setIsNewChatModalVisible(false)}
      >
        <SafeAreaView
          style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
          edges={['top', 'bottom', 'left', 'right']}
        >
          <AuroraBackground />

          <View
            style={[
              styles.modalHeader,
              {
                backgroundColor: colors.bg.secondary,
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: colors.border.subtle,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.md,
              },
            ]}
          >
            <IconButton
              icon={<ArrowLeft size={20} color={colors.icon.primary} />}
              onPress={() => setIsNewChatModalVisible(false)}
              accessibilityLabel="Close new chat modal"
            />
            <View style={{ flex: 1 }}>
              <Text style={[typography.h2, { color: colors.text.primary }]}>
                Select Contact
              </Text>
              <Text
                style={[typography.caption, { color: colors.text.secondary }]}
              >
                {users.length} {users.length === 1 ? 'contact' : 'contacts'} on
                TAVRA
              </Text>
            </View>
          </View>

          <View
            style={{
              backgroundColor: colors.bg.secondary,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm + 2,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.border.subtle,
            }}
          >
            <SearchBar
              value={newChatSearchQuery}
              onChangeText={setNewChatSearchQuery}
              placeholder="Search name, @username, or email..."
            />
          </View>

          <Pressable
            onPress={() => {
              setGroupNotice(
                'Group channels will sync automatically once group rooms are enabled on the server.',
              );
              setTimeout(() => setGroupNotice(null), 2600);
            }}
            style={({ pressed }) => [
              styles.createGroupCard,
              {
                marginHorizontal: spacing.lg,
                marginTop: spacing.md,
                marginBottom: spacing.sm,
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderRadius: radius.lg,
                padding: spacing.md,
                gap: spacing.md,
              },
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.groupIconBox,
                {
                  backgroundColor: colors.accent.primary,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Users size={20} color={colors.text.onAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text
                style={[typography.bodySemiBold, { color: colors.text.primary }]}
              >
                New Group
              </Text>
              <Text style={[typography.caption, { color: colors.text.secondary }]}>
                Collaborate with multiple contacts
              </Text>
            </View>
          </Pressable>

          {groupNotice ? (
            <View
              style={[
                styles.noticePill,
                {
                  marginHorizontal: spacing.lg,
                  marginBottom: spacing.sm,
                  backgroundColor: colors.accent.primarySoft,
                  borderColor: colors.accent.primary,
                  borderRadius: radius.md,
                  padding: spacing.sm + 2,
                },
              ]}
            >
              <Text
                style={[typography.caption, { color: colors.accent.primary }]}
              >
                {groupNotice}
              </Text>
            </View>
          ) : null}

          <FlashList
            data={filteredDirectoryUsers}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.xs,
              paddingBottom: spacing.xxl,
            }}
            ListEmptyComponent={() => (
              <EmptyState
                icon={<Search size={28} color={colors.icon.muted} />}
                title="No contacts found"
                description={
                  newChatSearchQuery
                    ? `No registered user matches "${newChatSearchQuery}"`
                    : 'No other registered contacts found.'
                }
              />
            )}
            renderItem={({ item }) => (
              <Pressable
                style={({ pressed }) => [
                  styles.directoryRow,
                  {
                    backgroundColor: colors.bg.secondary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.lg,
                    padding: spacing.md,
                    marginBottom: spacing.sm,
                    gap: spacing.md,
                  },
                  pressed && styles.pressed,
                ]}
                onPress={() => handleOpenChat(item)}
              >
                <Avatar
                  name={item.name}
                  avatarUrl={item.avatarUrl}
                  size={48}
                  isOnline={Boolean(item.isOnline)}
                />

                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: colors.text.primary },
                    ]}
                    numberOfLines={1}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text.secondary, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {item.userId ? `@${item.userId} • ` : ''}
                    {item.isOnline ? 'Online' : item.mobileNumber || item.email || 'Tap to chat'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.chatPill,
                    {
                      backgroundColor: colors.accent.primarySoft,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 2,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.accent.primary, fontWeight: '700' },
                    ]}
                  >
                    Chat
                  </Text>
                </View>
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerIconBtn: {
    position: 'relative',
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTextBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 26, 0.25)',
  },
  headerMenuCard: {
    position: 'absolute',
    minWidth: 215,
    borderWidth: 1,
    overflow: 'hidden',
  },
  headerMenuItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderWidth: 1,
  },
  confirmActions: {
    flexDirection: 'row',
  },
  confirmBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchSection: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fabWrap: {
    position: 'absolute',
    zIndex: 30,
  },
  fabStack: {
    alignItems: 'flex-end',
  },
  aiFabWrap: {
    marginRight: 7,
  },
  aiFabShadow: {
    height: 46,
  },
  aiFabRing: {
    width: '100%',
    height: '100%',
    padding: 2.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiFabInner: {
    width: '100%',
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
  },
  aiIconSlot: {
    width: 41,
    height: 41,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  aiTextSlot: {
    width: 124,
    paddingRight: 12,
    justifyContent: 'center',
    flexShrink: 0,
  },
  fab: {
    width: 60,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 26, 0.52)',
    justifyContent: 'flex-end',
  },
  quickSheet: {
    borderTopWidth: 1,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    alignSelf: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  createGroupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  groupIconBox: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noticePill: {
    borderWidth: 1,
  },
  directoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  chatPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});
