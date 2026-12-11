import { FlashList } from '@shopify/flash-list';
import { useFocusEffect, useRouter } from 'expo-router';
import { ArrowLeft, MessageCircle, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SearchBar } from '@/components/ui/SearchBar';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { useAuth } from '@/context/AuthContext';
import {
  onSocketConnect,
  onUserProfileUpdated,
  onUserStatus,
} from '@/services/socketService';
import { fetchAllUsers, UserItem } from '@/services/userService';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatLastSeen } from '@/utils/formatters';

export default function ContactsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token } = useAuth();
  const { colors, radius, spacing, typography } = useAuroraTheme();

  const [contacts, setContacts] = useState<UserItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const loadContacts = useCallback(async () => {
    setErrorMessage('');
    try {
      const response = await fetchAllUsers(token);
      if (response.success && Array.isArray(response.data)) {
        const filtered = response.data.filter((item) => {
          const isSameId = user?.id && item._id === user.id;
          const isSameEmail =
            Boolean(user?.email && item.email) &&
            item.email?.toLowerCase() === user!.email!.toLowerCase();
          return !isSameId && !isSameEmail;
        });
        setContacts(filtered);
      } else {
        setErrorMessage(response.message || 'Failed to load contacts.');
      }
    } catch {
      setErrorMessage('Network error. Could not load contacts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, user]);

  useEffect(() => {
    if (token) {
      logUserActivity('NAV', 'User opened Contact tab');
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      if (token) {
        loadContacts();
      }
    }, [loadContacts, token]),
  );

  useEffect(() => {
    if (!token) return;
    const unsubscribeConnect = onSocketConnect(() => {
      loadContacts();
    });
    return () => {
      unsubscribeConnect();
    };
  }, [loadContacts, token]);

  useEffect(() => {
    if (!token) return;
    const unsubscribe = onUserStatus((statusData) => {
      setContacts((prev) =>
        prev.map((c) =>
          c._id === statusData.userId
            ? {
              ...c,
              isOnline: statusData.isOnline,
              lastSeen: statusData.lastSeen || c.lastSeen,
            }
            : c,
        ),
      );
    });
    const unsubscribeProfile = onUserProfileUpdated((profile) => {
      setContacts((prev) =>
        prev.map((c) =>
          c._id === profile.userId
            ? {
              ...c,
              name: profile.fullName || profile.name || c.name,
              fullName: profile.fullName || c.fullName,
              avatarUrl: profile.avatarUrl,
              about: profile.about,
              showLastSeen: profile.showLastSeen,
              isOnline: profile.isOnline,
              lastSeen: profile.lastSeen,
            }
            : c,
        ),
      );
    });
    return () => {
      unsubscribe();
      unsubscribeProfile();
    };
  }, [token]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.fullName?.toLowerCase().includes(q) ||
        c.userId?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q),
    );
  }, [contacts, searchQuery]);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  };

  const handleOpenChat = (contact: UserItem) => {
    logUserActivity(
      'INTERACTION',
      `Opened chat from Contact tab: ${contact.name}`,
    );
    router.push({
      pathname: '/chat' as any,
      params: {
        userId: contact._id,
        userName: contact.name,
        userEmail: contact.email,
        userAvatar: contact.avatarUrl || '',
        userAbout: contact.about || '',
        userHandle: contact.userId || '',
      },
    });
  };

  return (
    <View style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}>
      <AuroraBackground />
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: 'transparent' }]}
        edges={['top', 'left', 'right']}
      >

        <ScreenHeader
          title="Contacts"
          subtitle={`${contacts.length} ${contacts.length === 1 ? 'person' : 'people'} on TAVRA`}
          leftSlot={
            <IconButton
              icon={<ArrowLeft size={20} color={colors.icon.primary} />}
              onPress={handleBack}
              accessibilityLabel="Back to chats"
            />
          }
          showDivider={false}
        />

        <View
          style={[
            styles.searchBarWrap,
            {
              backgroundColor: colors.bg.secondary,
              borderBottomColor: 'transparent',
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.sm,
              paddingBottom: spacing.md,
            },
          ]}
        >
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search name, @username, or email..."
          />
        </View>

        {loading ? (
          <View style={{ flex: 1, paddingTop: spacing.md }}>
            <SkeletonShimmer rows={6} />
          </View>
        ) : errorMessage && contacts.length === 0 ? (
          <EmptyState
            icon={<Users size={28} color={colors.status.error} />}
            title="Could not load contacts"
            description={errorMessage}
            actionLabel="Retry"
            onAction={loadContacts}
          />
        ) : (
          <FlashList
            data={filteredContacts}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{
              paddingBottom: Math.max(insets.bottom, spacing.md) + 100,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  loadContacts();
                }}
                colors={[colors.accent.primary, colors.accent.bright]}
                tintColor={colors.accent.primary}
              />
            }
            ListEmptyComponent={() => (
              <EmptyState
                icon={<Users size={28} color={colors.icon.accent} />}
                title="No contacts found"
                description={
                  searchQuery.trim()
                    ? `No contact matches "${searchQuery}"`
                    : 'Registered users will appear here.'
                }
              />
            )}
            renderItem={({ item, index }) => (
              <Animated.View
                entering={FadeInDown.duration(180).delay(Math.min(index * 24, 150))}
              >
                <Pressable
                  onPress={() => handleOpenChat(item)}
                  style={({ pressed }) => [
                    styles.contactRow,
                    {
                      backgroundColor: pressed
                        ? colors.bg.elevated
                        : colors.bg.glass,
                      borderColor: colors.border.subtle,
                      borderWidth: 1,
                      borderRadius: radius.xl,
                      marginHorizontal: spacing.lg,
                      marginBottom: spacing.sm + 2,
                      paddingHorizontal: spacing.md + 2,
                      paddingVertical: spacing.md,
                      gap: spacing.md,
                    },
                  ]}
                >
                  <Avatar
                    name={item.name}
                    avatarUrl={item.avatarUrl}
                    size={50}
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
                      {item.isOnline
                        ? 'Online'
                        : item.showLastSeen !== false && item.lastSeen
                          ? formatLastSeen(item.lastSeen)
                          : item.email}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.chatIconPill,
                      {
                        backgroundColor: colors.accent.primarySoft,
                        borderColor: colors.border.subtle,
                        borderWidth: 1,
                        borderRadius: radius.full,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.xs + 2,
                        gap: spacing.xs,
                      },
                    ]}
                  >
                    <MessageCircle size={14} color={colors.icon.primary} />
                    <Text
                      style={[
                        typography.micro,
                        { color: colors.text.primary, fontWeight: '700' },
                      ]}
                    >
                      Chat
                    </Text>
                  </View>
                </Pressable>
              </Animated.View>
            )}
          />
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  searchBarWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chatIconPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
});
