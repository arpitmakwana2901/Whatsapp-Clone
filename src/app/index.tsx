// src/app/index.tsx
// Chats Tab Screen - Aurora UI with real-time backend users, conversations summary, typing & unread badges

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Clock,
  MessageSquarePlus,
  Phone,
  Pin,
  Search,
  Sparkles,
  Star,
  User,
  Users,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { fetchAllUsers, UserItem } from '@/services/userService';
import {
  fetchConversationsSummary,
  ConversationSummary,
  getMessagePreviewLabel,
  resolveMediaUrl,
} from '@/services/messageService';
import {
  onUserStatus,
  onUserTyping,
  onUserProfileUpdated,
  onSocketConnect,
  onReceiveMessage,
  onMessageStatusUpdate,
} from '@/services/socketService';
import { useChatStore } from '@/store/useChatStore';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { useAuroraTheme } from '@/theme';
import { ChatListRow } from '@/types/chat';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { ChatListItem } from '@/components/ui/ChatListItem';
import { FilterChips } from '@/components/ui/FilterChips';
import { GradientButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { SearchBar } from '@/components/ui/SearchBar';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { logUserActivity } from '@/utils/activityLogger';

export default function ChatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();
  const { user, token, isLoading: isAuthLoading, refreshUser } = useAuth();
  const callHistoryButtonPress = useAuroraPress(0.92, 0.85);
  const profileButtonPress = useAuroraPress(0.92, 0.85);
  const [headerAvatarFailedUri, setHeaderAvatarFailedUri] = useState<string | null>(null);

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
    togglePin,
    toggleArchive,
    toggleMute,
    toggleFavorite,
    hideChat,
    restoreHiddenChat,
  } = useChatStore();

  // State for users list, conversations summary, and statuses (existing backend logic preserved)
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

  // State for "Start New Chat" modal & live search
  const [isNewChatModalVisible, setIsNewChatModalVisible] =
    useState<boolean>(false);
  const [newChatSearchQuery, setNewChatSearchQuery] = useState<string>('');

  const fabPress = useAuroraPress(0.94, 0.9);

  // Function to load users and conversation summaries in parallel from backend APIs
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
          const isSameId = user?.id && item._id === user.id;
          const isSameEmail =
            user?.email &&
            item.email.toLowerCase() === user.email.toLowerCase();
          return !isSameId && !isSameEmail;
        });

        logUserActivity('SYSTEM', 'Users and conversations loaded successfully', {
          totalRegistered: usersResponse.data.length,
          availableContactsCount: filteredUsers.length,
        });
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
  }, [token, user]);

  // Fetch users when screen loads or token changes
  useEffect(() => {
    if (token) {
      logUserActivity('NAV', 'Viewing Chats tab (Home)', {
        currentUser: user?.email,
      });
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadData();
    }
  }, [loadData, token, user?.email]);

  // Refresh contacts & avatars whenever returning to Chats tab or reconnecting socket
  useFocusEffect(
    useCallback(() => {
      if (token) {
        loadData();
        refreshUser();
      }
    }, [loadData, refreshUser, token]),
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

  // Real-time listener for contact online / offline updates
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

  // Real-time listener for typing indicator events from contacts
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

  // Real-time listener for incoming messages to increment unread count & update last message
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
            unreadCount: (existing?.unreadCount || 0) + 1,
            lastMessage: getMessagePreviewLabel(message),
            lastMessageAt: message.createdAt,
            lastMessageStatus: 'delivered',
            isOutgoing: false,
          },
        };
      });
    });

    const unsubscribeStatus = onMessageStatusUpdate((update) => {
      const targetId = update.receiverId;
      if (!targetId || (update.status !== 'delivered' && update.status !== 'seen')) {
        return;
      }

      setConversationsMap((prev) => {
        const existing = prev[targetId];
        if (!existing) return prev;
        // Never downgrade a message that is already marked "seen"
        if (existing.lastMessageStatus === 'seen' && update.status === 'delivered') {
          return prev;
        }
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
      unsubscribeStatus();
    };
  }, [restoreHiddenChat, token]);

  // Pull-to-refresh handler
  const handleRefresh = () => {
    logUserActivity('INTERACTION', 'User pulled to refresh contact list');
    setRefreshing(true);
    loadData();
  };

  // Navigate to individual chat screen & clear local unread count
  const handleOpenChat = useCallback(
    (selectedUser: UserItem) => {
      logUserActivity('INTERACTION', `User opened chat with "${selectedUser.name}"`, {
        contactId: selectedUser._id,
        name: selectedUser.name,
        email: selectedUser.email,
      });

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

  // Build filtered & sectioned chat rows (PINNED + RECENT)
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
      rows.push({
        type: 'header',
        id: 'header-recent',
        title: 'RECENT',
        count: recentList.length,
      });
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

  // Live search filtering for the "Start New Chat" modal directory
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

  const renderChatRow = useCallback(
    ({ item }: { item: ChatListRow }) => {
      if (item.type === 'header') {
        return (
          <View
            style={[
              styles.sectionHeader,
              {
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.md,
                paddingBottom: spacing.xs + 2,
              },
            ]}
          >
            <Text
              style={[
                typography.micro,
                {
                  color: colors.text.muted,
                  letterSpacing: 1.5,
                  fontWeight: '700',
                },
              ]}
            >
              {item.title}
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
          onPress={handleOpenChat}
          onLongPress={(u) => setQuickActionUser(u)}
          onArchive={handleArchiveChat}
          onDelete={handleDeleteChat}
        />
      );
    },
    [
      colors.text.muted,
      handleArchiveChat,
      handleDeleteChat,
      handleOpenChat,
      spacing.md,
      spacing.xl,
      spacing.xs,
      typography.micro,
    ],
  );

  if (isAuthLoading) {
    return null;
  }

  if (!token) {
    return <Redirect href={'/login' as any} />;
  }

  const resolvedProfileAvatar = resolveMediaUrl(user?.avatarUrl);
  const showHeaderProfileImage = Boolean(
    resolvedProfileAvatar && headerAvatarFailedUri !== resolvedProfileAvatar,
  );

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      {/* Clean Dynamic Header (Chats / Unread / Groups / Favourites) + Round Profile Button */}
      <View
        style={[
          styles.headerBar,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.sm + 4,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border.subtle,
            marginBottom: spacing.sm,
          },
        ]}
      >
        <View style={styles.headerTitleCol}>
          <Animated.Text
            key={activeFilter}
            entering={FadeIn.duration(180)}
            style={[typography.display, { color: colors.text.primary }]}
          >
            {activeFilter}
          </Animated.Text>
          <View style={styles.headerSubtitleRow}>
            <View
              style={[
                styles.headerStatusDot,
                { backgroundColor: colors.accent.secondary },
              ]}
            />
            <Text
              style={[
                typography.micro,
                { color: colors.text.muted, letterSpacing: 0.4 },
              ]}
            >
              TAVRA • {users.length} {users.length === 1 ? 'contact' : 'contacts'}
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <Animated.View style={callHistoryButtonPress.animatedStyle}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                logUserActivity('NAV', 'Tapped header call history button');
                router.push('/calls' as any);
              }}
              onPressIn={callHistoryButtonPress.onPressIn}
              onPressOut={callHistoryButtonPress.onPressOut}
              hitSlop={8}
              accessibilityLabel="Open call history"
              accessibilityRole="button"
              style={styles.callHistoryWrap}
            >
              <LinearGradient
                colors={
                  isDark
                    ? ['rgba(0, 217, 192, 0.55)', 'rgba(108, 92, 231, 0.5)']
                    : ['rgba(0, 184, 163, 0.45)', 'rgba(108, 92, 231, 0.4)']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.callHistoryRing,
                  shadows.soft,
                  { borderRadius: radius.full },
                ]}
              >
                <View
                  style={[
                    styles.callHistoryOrb,
                    {
                      backgroundColor: isDark ? '#121B2E' : '#F4F7FC',
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  <Phone
                    size={15}
                    color={colors.accent.secondary}
                    strokeWidth={2.2}
                  />
                </View>
              </LinearGradient>
              <View
                style={[
                  styles.callHistoryBadge,
                  {
                    backgroundColor: colors.accent.primary,
                    borderColor: colors.bg.primary,
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Clock
                  size={8}
                  color={colors.text.onAccent}
                  strokeWidth={2.6}
                />
              </View>
            </Pressable>
          </Animated.View>

          <Animated.View style={profileButtonPress.animatedStyle}>
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                logUserActivity('NAV', 'Tapped header profile avatar');
                router.push('/profile' as any);
              }}
              onPressIn={profileButtonPress.onPressIn}
              onPressOut={profileButtonPress.onPressOut}
              hitSlop={8}
              accessibilityLabel="Open profile"
              accessibilityRole="button"
            >
              <LinearGradient
                colors={colors.accent.ringGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.profileAvatarRing,
                  shadows.soft,
                  { borderRadius: radius.full },
                ]}
              >
                <View
                  style={[
                    styles.profileAvatarInner,
                    {
                      backgroundColor: isDark
                        ? colors.bg.secondary
                        : colors.bg.primary,
                      borderColor: colors.bg.primary,
                      borderRadius: radius.full,
                    },
                  ]}
                >
                  {showHeaderProfileImage && resolvedProfileAvatar ? (
                    <Image
                      source={{ uri: resolvedProfileAvatar }}
                      style={styles.profileAvatarImage}
                      contentFit="cover"
                      transition={150}
                      onError={() => {
                        setHeaderAvatarFailedUri(resolvedProfileAvatar);
                      }}
                    />
                  ) : (
                    <View
                      style={[
                        styles.profileAvatarFallback,
                        {
                          backgroundColor: colors.accent.primarySoft,
                          borderRadius: radius.full,
                        },
                      ]}
                    >
                      <User
                        size={22}
                        color={colors.accent.primary}
                        strokeWidth={2.2}
                      />
                    </View>
                  )}
                </View>
              </LinearGradient>
            </Pressable>
          </Animated.View>
        </View>
      </View>

      {/* Filter Chips */}
      <View style={{ marginBottom: spacing.xs + 2 }}>
        <FilterChips activeFilter={activeFilter} onSelect={setActiveFilter} />
      </View>

      {/* Floating Glassmorphic Search Bar */}
      <Animated.View
        entering={FadeInDown.duration(180)}
        style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.xs }}
      >
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search people or messages..."
        />
      </Animated.View>

      {/* Main Content Area */}
      {loading ? (
        <View style={{ flex: 1, paddingTop: spacing.md }}>
          <SkeletonShimmer rows={6} />
        </View>
      ) : errorMessage && users.length === 0 ? (
        <View style={[styles.centered, { paddingHorizontal: spacing.xxl }]}>
          <LinearGradient
            colors={[colors.status.errorSoft, colors.bg.tertiary]}
            style={[
              styles.emptyOrb,
              { borderRadius: radius.xl, marginBottom: spacing.lg },
            ]}
          >
            <Sparkles size={32} color={colors.status.error} />
          </LinearGradient>
          <Text
            style={[
              typography.h2,
              { color: colors.text.primary, marginBottom: spacing.xs },
            ]}
          >
            Connection hiccup
          </Text>
          <Text
            style={[
              typography.body,
              {
                color: colors.text.secondary,
                textAlign: 'center',
                marginBottom: spacing.lg,
              },
            ]}
          >
            {errorMessage}
          </Text>
          <GradientButton label="Retry" compact onPress={loadData} />
        </View>
      ) : (
        <FlashList
          data={listRows}
          keyExtractor={(item) => item.id}
          getItemType={(item) => item.type}
          renderItem={renderChatRow}
          contentContainerStyle={{
            paddingBottom: Math.max(insets.bottom, spacing.md) + 110,
            paddingTop: spacing.xs,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={[colors.accent.primary, colors.accent.secondary]}
              tintColor={colors.accent.secondary}
            />
          }
          ListEmptyComponent={() => (
            <View
              style={[
                styles.emptyContainer,
                {
                  paddingHorizontal: spacing.xxxl,
                  paddingVertical: spacing.huge + 16,
                },
              ]}
            >
              <LinearGradient
                colors={[
                  colors.accent.primarySoft,
                  colors.accent.secondarySoft,
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.emptyOrb,
                  {
                    borderRadius: radius.xl,
                    borderColor: colors.border.medium,
                    marginBottom: spacing.lg,
                  },
                ]}
              >
                <MessageSquarePlus size={34} color={colors.accent.secondary} />
              </LinearGradient>
              <Text
                style={[
                  typography.h2,
                  { color: colors.text.primary, marginBottom: spacing.sm },
                ]}
              >
                {activeFilter === 'Groups'
                  ? 'No group threads yet'
                  : activeFilter !== 'Chats' || searchQuery.trim()
                  ? 'Nothing matches this view'
                  : 'Your inbox is sparkling clean'}
              </Text>
              <Text
                style={[
                  typography.body,
                  {
                    color: colors.text.secondary,
                    textAlign: 'center',
                    marginBottom: spacing.xl,
                  },
                ]}
              >
                {activeFilter === 'Groups'
                  ? 'Create a group space from the New Chat button to collaborate with multiple teammates.'
                  : activeFilter !== 'Chats' || searchQuery.trim()
                  ? 'Try switching filters or clearing your search query.'
                  : 'Start a real-time conversation by tapping the glowing compose button below.'}
              </Text>
              {activeFilter !== 'Chats' || searchQuery.trim() ? (
                <GradientButton
                  label="Show All Chats"
                  compact
                  onPress={() => {
                    setActiveFilter('Chats');
                    setSearchQuery('');
                  }}
                />
              ) : (
                <GradientButton
                  label="Start New Chat"
                  compact
                  onPress={() => {
                    setNewChatSearchQuery('');
                    setIsNewChatModalVisible(true);
                  }}
                />
              )}
            </View>
          )}
        />
      )}

      {/* Floating Action Button (FAB) to Start New Chat */}
      <Animated.View
        style={[
          fabPress.animatedStyle,
          styles.fabWrap,
          {
            bottom: Math.max(insets.bottom, spacing.md) + 78,
            right: spacing.lg,
          },
        ]}
      >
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
          style={[shadows.glow, { borderRadius: radius.full }]}
        >
          <LinearGradient
            colors={colors.accent.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.fab, { borderRadius: radius.full }]}
          >
            <MessageSquarePlus size={24} color={colors.text.onAccent} />
          </LinearGradient>
        </Pressable>
      </Animated.View>

      {/* Long-Press Quick Action Sheet (Pin / Mute / Favorite / Archive) */}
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
                borderColor: colors.border.medium,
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
                  style={[
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}
                  onPress={() => {
                    togglePin(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Pin size={19} color={colors.accent.primary} />
                  <Text style={[typography.body, { color: colors.text.primary }]}>
                    {pinnedIds.includes(quickActionUser._id)
                      ? 'Unpin conversation'
                      : 'Pin to top'}
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}
                  onPress={() => {
                    toggleFavorite(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Star size={19} color={colors.status.warning} />
                  <Text style={[typography.body, { color: colors.text.primary }]}>
                    {favoriteIds.includes(quickActionUser._id)
                      ? 'Remove from Favorites'
                      : 'Add to Favorites'}
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}
                  onPress={() => {
                    toggleMute(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <BellOff size={19} color={colors.text.secondary} />
                  <Text style={[typography.body, { color: colors.text.primary }]}>
                    {mutedIds.includes(quickActionUser._id)
                      ? 'Unmute notifications'
                      : 'Mute notifications'}
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.quickRow,
                    {
                      borderRadius: radius.md,
                      padding: spacing.md,
                      gap: spacing.md,
                    },
                  ]}
                  onPress={() => {
                    toggleArchive(quickActionUser._id);
                    setQuickActionUser(null);
                  }}
                >
                  <Archive size={19} color={colors.accent.secondary} />
                  <Text style={[typography.body, { color: colors.text.primary }]}>
                    Archive conversation
                  </Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Full-Screen "New Chat / Contacts" Modal with Live Search Bar & Create Group CTA */}
      <Modal
        visible={isNewChatModalVisible}
        animationType="slide"
        onRequestClose={() => setIsNewChatModalVisible(false)}
      >
        <SafeAreaView
          style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
          edges={['top', 'bottom', 'left', 'right']}
        >
          <AuroraBackground subtle />

          <View
            style={[
              styles.modalHeader,
              {
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.md,
              },
            ]}
          >
            <IconButton
              icon={<ArrowLeft size={20} color={colors.text.primary} />}
              onPress={() => setIsNewChatModalVisible(false)}
              accessibilityLabel="Close new chat modal"
            />
            <View style={{ flex: 1 }}>
              <Text style={[typography.h2, { color: colors.text.primary }]}>
                New Chat
              </Text>
              <Text
                style={[typography.caption, { color: colors.text.secondary }]}
              >
                {users.length} {users.length === 1 ? 'contact' : 'contacts'} on
                TAVRA
              </Text>
            </View>
          </View>

          <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
            <SearchBar
              value={newChatSearchQuery}
              onChangeText={setNewChatSearchQuery}
              placeholder="Search name, @username, or email..."
            />
          </View>

          {/* Create Group CTA Stub */}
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
                marginBottom: spacing.md,
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.medium,
                borderRadius: radius.lg,
                padding: spacing.md,
                gap: spacing.md,
              },
              pressed && styles.pressed,
            ]}
          >
            <LinearGradient
              colors={colors.accent.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.groupIconBox, { borderRadius: radius.md }]}
            >
              <Users size={20} color={colors.text.onAccent} />
            </LinearGradient>
            <View style={{ flex: 1 }}>
              <Text
                style={[typography.bodySemiBold, { color: colors.text.primary }]}
              >
                Create Group
              </Text>
              <Text style={[typography.caption, { color: colors.text.muted }]}>
                Start a shared workspace with multiple contacts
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
              <Text style={[typography.caption, { color: colors.text.primary }]}>
                {groupNotice}
              </Text>
            </View>
          ) : null}

          <FlashList
            data={filteredDirectoryUsers}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.xxl,
            }}
            ListEmptyComponent={() => (
              <View
                style={[
                  styles.emptyContainer,
                  { paddingVertical: spacing.huge },
                ]}
              >
                <Search size={36} color={colors.text.muted} />
                <Text
                  style={[
                    typography.h2,
                    { color: colors.text.primary, marginTop: spacing.md },
                  ]}
                >
                  No contacts found
                </Text>
                <Text
                  style={[
                    typography.caption,
                    {
                      color: colors.text.secondary,
                      textAlign: 'center',
                      marginTop: spacing.xs,
                    },
                  ]}
                >
                  {newChatSearchQuery
                    ? `No registered user matches "${newChatSearchQuery}"`
                    : 'No other registered contacts found.'}
                </Text>
              </View>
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
                      { color: colors.text.muted, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {item.userId ? `@${item.userId} • ` : ''}
                    {item.isOnline ? 'Online • ' : ''}
                    {item.email}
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
                      { color: colors.accent.secondary, fontWeight: '700' },
                    ]}
                  >
                    Message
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
  headerTitleCol: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  callHistoryWrap: {
    position: 'relative',
  },
  callHistoryRing: {
    width: 38,
    height: 38,
    padding: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHistoryOrb: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  callHistoryBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 15,
    height: 15,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerSubtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  headerStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  profileAvatarRing: {
    width: 48,
    height: 48,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarInner: {
    width: 44,
    height: 44,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileAvatarImage: {
    width: '100%',
    height: '100%',
  },
  profileAvatarFallback: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyOrb: {
    width: 78,
    height: 78,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabWrap: {
    position: 'absolute',
    zIndex: 30,
  },
  fab: {
    width: 58,
    height: 58,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.65)',
    justifyContent: 'flex-end',
  },
  quickSheet: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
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
