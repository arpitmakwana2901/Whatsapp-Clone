import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { MessageCircle, Users } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { fetchAllUsers, UserItem } from '@/services/userService';
import { onSocketConnect, onUserProfileUpdated, onUserStatus } from '@/services/socketService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GradientButton } from '@/components/ui/GradientButton';
import { SearchBar } from '@/components/ui/SearchBar';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { logUserActivity } from '@/utils/activityLogger';
import { formatLastSeen } from '@/utils/formatters';

export default function ContactsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token } = useAuth();
  const { colors, isDark, radius, spacing, typography } = useAuroraTheme();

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
            user?.email &&
            item.email.toLowerCase() === user.email.toLowerCase();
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
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadContacts();
    }
  }, [loadContacts, token]);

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

  const handleOpenChat = (contact: UserItem) => {
    logUserActivity('INTERACTION', `Opened chat from Contact tab: ${contact.name}`);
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
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      <View
        style={[
          styles.header,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.md,
            paddingBottom: spacing.sm,
          },
        ]}
      >
        <View>
          <Text style={[typography.display, { color: colors.text.primary }]}>
            Contact
          </Text>
          <Text style={[typography.caption, { color: colors.text.secondary }]}>
            {contacts.length} {contacts.length === 1 ? 'person' : 'people'} on TAVRA
          </Text>
        </View>
      </View>

      <Animated.View
        entering={FadeInDown.duration(180)}
        style={{ paddingHorizontal: spacing.xl, marginBottom: spacing.sm }}
      >
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search name, @username, or email..."
        />
      </Animated.View>

      {loading ? (
        <View style={{ flex: 1, paddingTop: spacing.sm }}>
          <SkeletonShimmer rows={6} />
        </View>
      ) : errorMessage && contacts.length === 0 ? (
        <View style={[styles.centered, { paddingHorizontal: spacing.xxl }]}>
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
          <GradientButton label="Retry" compact onPress={loadContacts} />
        </View>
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
              colors={[colors.accent.primary, colors.accent.secondary]}
              tintColor={colors.accent.secondary}
            />
          }
          ListEmptyComponent={() => (
            <View style={[styles.centered, { paddingVertical: spacing.huge }]}>
              <Users size={36} color={colors.text.muted} />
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
                {searchQuery.trim()
                  ? `No contact matches "${searchQuery}"`
                  : 'Registered users will appear here.'}
              </Text>
            </View>
          )}
          renderItem={({ item, index }) => (
            <Animated.View entering={FadeInDown.duration(200).delay(Math.min(index * 28, 180))}>
              <Pressable
                onPress={() => handleOpenChat(item)}
                style={({ pressed }) => [
                  styles.contactRow,
                  {
                    paddingHorizontal: spacing.xl,
                    paddingVertical: spacing.md + 3,
                    gap: spacing.md + 2,
                  },
                  pressed && { opacity: 0.78 },
                ]}
              >
                <Avatar
                  name={item.name}
                  avatarUrl={item.avatarUrl}
                  size={52}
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
                      borderColor: isDark
                        ? 'rgba(108, 92, 231, 0.28)'
                        : 'rgba(108, 92, 231, 0.18)',
                      borderWidth: 1,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.xs + 2,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <MessageCircle size={14} color={colors.accent.primary} />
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
              <View
                style={[
                  styles.hairline,
                  {
                    backgroundColor: colors.border.subtle,
                    marginLeft: 86,
                    marginRight: spacing.xl,
                  },
                ]}
              />
            </Animated.View>
          )}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
