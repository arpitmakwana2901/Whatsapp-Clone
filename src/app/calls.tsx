import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneCall,
  PhoneMissed,
  Video,
  X,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { SearchBar } from '@/components/ui/SearchBar';
import { useAuth } from '@/context/AuthContext';
import { CallHistoryItem, CallType, fetchCallHistory } from '@/services/callService';
import { fetchAllUsers, UserItem } from '@/services/userService';
import { useCallStore } from '@/store/useCallStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatMessageTime } from '@/utils/formatters';

type CallFilter = 'all' | 'missed';

const formatCallDurationLabel = (item: CallHistoryItem): string => {
  if (item.isMissed || item.status === 'missed') return 'Missed';
  if (item.status === 'rejected') return 'Declined';
  if (item.status === 'busy') return 'Busy';
  if (item.status === 'cancelled') return 'Cancelled';
  if (!item.durationSec || item.durationSec <= 0) return 'No answer';

  const mins = Math.floor(item.durationSec / 60);
  const secs = item.durationSec % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
};

export default function CallsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();
  const { token, user } = useAuth();
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const callHistoryVersion = useCallStore((s) => s.callHistoryVersion);

  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<CallFilter>('all');

  const [isNewCallOpen, setIsNewCallOpen] = useState(false);
  const [contacts, setContacts] = useState<UserItem[]>([]);
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  const [contactSearch, setContactSearch] = useState('');

  const loadCalls = useCallback(async () => {
    if (!token) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }
    const res = await fetchCallHistory(token);
    if (res.success) {
      setCalls(res.data);
    }
    setIsLoading(false);
    setIsRefreshing(false);
  }, [token]);

  useEffect(() => {
    logUserActivity('NAV', 'User opened Calls tab');
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCalls();
    }, [loadCalls]),
  );

  useEffect(() => {
    if (!token || callHistoryVersion === 0) return;
    let cancelled = false;
    fetchCallHistory(token).then((res) => {
      if (cancelled) return;
      if (res.success) {
        setCalls(res.data);
      }
      setIsLoading(false);
      setIsRefreshing(false);
    });
    return () => {
      cancelled = true;
    };
  }, [callHistoryVersion, token]);

  const handleOpenNewCall = async () => {
    setIsNewCallOpen(true);
    setContactSearch('');
    if (!token) return;
    setIsLoadingContacts(true);
    const res = await fetchAllUsers(token);
    if (res.success && res.data) {
      setContacts(res.data.filter((u) => u._id !== user?.id));
    }
    setIsLoadingContacts(false);
  };

  const handleCallBack = (item: CallHistoryItem, overrideType?: CallType) => {
    if (!item.peer?.id) {
      logUserActivity('CALL', 'Calls screen callback skipped: missing peer.id', {
        historyId: item.id,
      });
      return;
    }
    const callType = overrideType || item.callType;
    logUserActivity('CALL', 'User initiated callback from Calls screen', {
      historyId: item.id,
      peerId: item.peer.id,
      peerName: item.peer.fullName,
      callType,
    });
    startOutgoingCall(item.peer, callType);
  };

  const handleCallContact = (contact: UserItem, callType: CallType) => {
    setIsNewCallOpen(false);
    logUserActivity('CALL', 'User initiated new call from Calls contact picker', {
      peerId: contact._id,
      peerName: contact.fullName || contact.name,
      callType,
    });
    startOutgoingCall(
      {
        id: contact._id,
        _id: contact._id,
        fullName: contact.fullName || contact.name,
        name: contact.name,
        userId: contact.userId,
        avatarUrl: contact.avatarUrl,
      },
      callType,
    );
  };

  const missedCount = useMemo(
    () => calls.filter((c) => c.isMissed || c.status === 'missed').length,
    [calls],
  );

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calls.filter((item) => {
      const isMissed = item.isMissed || item.status === 'missed';
      if (activeFilter === 'missed' && !isMissed) return false;
      if (!q) return true;
      const peerName = (item.peer?.fullName || '').toLowerCase();
      const peerId = (item.peer?.userId || '').toLowerCase();
      return peerName.includes(q) || peerId.includes(q);
    });
  }, [calls, searchQuery, activeFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter((c) => {
      const displayName = (c.fullName || c.name || '').toLowerCase();
      const uid = (c.userId || '').toLowerCase();
      return displayName.includes(q) || uid.includes(q);
    });
  }, [contacts, contactSearch]);

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      {/* Apple WhatsApp Calls Top Bar: Centered All/Missed Segmented Pill + Right New Call */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: spacing.xs,
        }}
      >
        <View style={{ width: 34 }} />
        <View
          style={{
            flexDirection: 'row',
            backgroundColor: isDark ? colors.bg.tertiary : '#E5E5EA',
            borderRadius: 9,
            padding: 2,
          }}
        >
          {(['all', 'missed'] as const).map((filterKey) => {
            const active = activeFilter === filterKey;
            const label =
              filterKey === 'all'
                ? 'All'
                : missedCount > 0
                  ? `Missed (${missedCount})`
                  : 'Missed';

            return (
              <Pressable
                key={filterKey}
                onPress={() => setActiveFilter(filterKey)}
                style={{
                  paddingHorizontal: 18,
                  paddingVertical: 6,
                  borderRadius: 7,
                  backgroundColor: active
                    ? isDark
                      ? '#3A3A3C'
                      : '#FFFFFF'
                    : 'transparent',
                }}
              >
                <Text
                  style={[
                    typography.caption,
                    {
                      color: active
                        ? colors.text.primary
                        : colors.text.secondary,
                      fontWeight: active ? '600' : '500',
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <IconButton
          icon={<PhoneCall size={18} color={colors.icon.accent} />}
          size={34}
          variant="tint"
          onPress={handleOpenNewCall}
          accessibilityLabel="Start a new call"
        />
      </View>

      {/* Large Apple Calls Title + Search */}
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: 2,
          paddingBottom: spacing.sm,
          gap: spacing.sm,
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
          Calls
        </Text>
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search"
        />
      </View>

      {isLoading ? (
        <LoadingState message="Loading call history..." />
      ) : (
        <FlatList
          data={filteredCalls}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => {
                setIsRefreshing(true);
                loadCalls();
              }}
              tintColor={colors.accent.primary}
            />
          }
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.xs,
            paddingBottom: 92,
            gap: spacing.sm,
          }}
          ListEmptyComponent={
            <EmptyState
              icon={
                activeFilter === 'missed' ? (
                  <PhoneMissed size={28} color={colors.status.error} />
                ) : (
                  <Phone size={28} color={colors.icon.accent} />
                )
              }
              title={
                searchQuery.trim()
                  ? 'No matching calls'
                  : activeFilter === 'missed'
                    ? 'No missed calls'
                    : 'No calls yet'
              }
              description={
                searchQuery.trim()
                  ? 'Try searching for another contact name.'
                  : activeFilter === 'missed'
                    ? 'You have answered or returned every call.'
                    : 'Start a crystal-clear voice or video call with anyone in your contacts.'
              }
              actionLabel={!searchQuery.trim() ? 'Start a Call' : undefined}
              onAction={!searchQuery.trim() ? handleOpenNewCall : undefined}
            />
          }
          renderItem={({ item, index }) => {
            const peerName = item.peer?.fullName || 'Unknown User';
            const isMissed = item.isMissed || item.status === 'missed';
            const timeLabel = formatMessageTime(item.initiatedAt);
            const statusSuffix = formatCallDurationLabel(item);

            return (
              <Animated.View
                entering={FadeInDown.duration(200).delay(Math.min(index, 8) * 35)}
              >
                <Pressable
                  onPress={() => handleCallBack(item)}
                  style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}
                >
                  <GlassCard padding={spacing.md}>
                    <View style={[styles.row, { gap: spacing.md }]}>
                      <Avatar
                        name={peerName}
                        avatarUrl={item.peer?.avatarUrl}
                        size={48}
                        ringColor={isMissed ? colors.status.error : undefined}
                      />

                      <View style={styles.infoCol}>
                        <Text
                          style={[
                            typography.bodySemiBold,
                            {
                              color: isMissed
                                ? colors.status.error
                                : colors.text.primary,
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {peerName}
                        </Text>

                        <View
                          style={[
                            styles.metaRow,
                            { gap: spacing.xs, marginTop: 3 },
                          ]}
                        >
                          {isMissed ? (
                            <PhoneMissed size={14} color={colors.status.error} />
                          ) : item.direction === 'incoming' ? (
                            <ArrowDownLeft
                              size={14}
                              color={colors.icon.accentSecondary}
                            />
                          ) : (
                            <ArrowUpRight
                              size={14}
                              color={colors.icon.accentSecondary}
                            />
                          )}
                          <Text
                            style={[
                              typography.caption,
                              { color: colors.text.secondary },
                            ]}
                            numberOfLines={1}
                          >
                            {timeLabel} • {statusSuffix}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.actionPair, { gap: spacing.xs }]}>
                        <IconButton
                          icon={
                            <Phone
                              size={17}
                              color={
                                item.callType === 'voice'
                                  ? colors.icon.accent
                                  : colors.icon.secondary
                              }
                            />
                          }
                          size={36}
                          variant={
                            item.callType === 'voice' ? 'tint' : 'ghost'
                          }
                          onPress={() => handleCallBack(item, 'voice')}
                          accessibilityLabel={`Voice call ${peerName}`}
                        />
                        <IconButton
                          icon={
                            <Video
                              size={17}
                              color={
                                item.callType === 'video'
                                  ? colors.icon.accent
                                  : colors.icon.secondary
                              }
                            />
                          }
                          size={36}
                          variant={
                            item.callType === 'video' ? 'tint' : 'ghost'
                          }
                          onPress={() => handleCallBack(item, 'video')}
                          accessibilityLabel={`Video call ${peerName}`}
                        />
                      </View>
                    </View>
                  </GlassCard>
                </Pressable>
              </Animated.View>
            );
          }}
        />
      )}

      {/* Floating Start New Call Button */}
      <Pressable
        onPress={handleOpenNewCall}
        style={({ pressed }) => [
          styles.fab,
          shadows.glow,
          {
            backgroundColor: colors.accent.primary,
            borderRadius: radius.lg,
            bottom: Math.max(insets.bottom, 10) + 74,
            right: spacing.lg,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
        accessibilityLabel="New call"
      >
        <PhoneCall size={22} color={colors.text.onAccent} />
      </Pressable>

      {/* New Call Contact Picker Modal */}
      <Modal
        visible={isNewCallOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsNewCallOpen(false)}
      >
        <View
          style={[
            styles.modalBackdrop,
            { backgroundColor: 'rgba(11, 20, 26, 0.62)' },
          ]}
        >
          <View
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.bg.secondary,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                borderColor: colors.border.subtle,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.lg,
                paddingBottom: spacing.xl,
              },
            ]}
          >
            <View style={[styles.modalHeader, { marginBottom: spacing.md }]}>
              <View style={{ flex: 1 }}>
                <Text style={[typography.h2, { color: colors.text.primary }]}>
                  New Call
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.secondary, marginTop: 2 },
                  ]}
                >
                  Choose a contact for voice or video call
                </Text>
              </View>
              <IconButton
                icon={<X size={18} color={colors.icon.primary} />}
                size={36}
                variant="glass"
                onPress={() => setIsNewCallOpen(false)}
                accessibilityLabel="Close new call dialog"
              />
            </View>

            <SearchBar
              value={contactSearch}
              onChangeText={setContactSearch}
              placeholder="Search contacts..."
              style={{ marginBottom: spacing.md }}
            />

            {isLoadingContacts ? (
              <LoadingState size="small" message="Loading contacts..." />
            ) : (
              <FlatList
                data={filteredContacts}
                keyExtractor={(item) => item._id}
                style={{ maxHeight: 420 }}
                contentContainerStyle={{ gap: spacing.xs }}
                ListEmptyComponent={
                  <EmptyState
                    icon={<Phone size={24} color={colors.icon.accent} />}
                    title="No contacts found"
                    description="Try a different search query."
                  />
                }
                renderItem={({ item }) => {
                  const displayName = item.fullName || item.name;
                  return (
                    <View
                      style={[
                        styles.contactRow,
                        {
                          paddingVertical: spacing.sm,
                          paddingHorizontal: spacing.xs,
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.border.subtle,
                          gap: spacing.md,
                        },
                      ]}
                    >
                      <Avatar
                        name={displayName}
                        avatarUrl={item.avatarUrl}
                        size={44}
                        isOnline={item.isOnline}
                      />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            typography.bodySemiBold,
                            { color: colors.text.primary },
                          ]}
                          numberOfLines={1}
                        >
                          {displayName}
                        </Text>
                        <Text
                          style={[
                            typography.micro,
                            { color: colors.text.secondary, marginTop: 2 },
                          ]}
                          numberOfLines={1}
                        >
                          {item.userId ? `@${item.userId}` : item.email}
                        </Text>
                      </View>
                      <View style={[styles.actionPair, { gap: spacing.xs }]}>
                        <IconButton
                          icon={
                            <Phone size={17} color={colors.icon.accent} />
                          }
                          size={36}
                          variant="tint"
                          onPress={() => handleCallContact(item, 'voice')}
                          accessibilityLabel={`Voice call ${displayName}`}
                        />
                        <IconButton
                          icon={
                            <Video size={17} color={colors.icon.accentSecondary} />
                          }
                          size={36}
                          variant="tint"
                          onPress={() => handleCallContact(item, 'video')}
                          accessibilityLabel={`Video call ${displayName}`}
                        />
                      </View>
                    </View>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterChip: {
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  infoCol: {
    flex: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionPair: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  fab: {
    position: 'absolute',
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
