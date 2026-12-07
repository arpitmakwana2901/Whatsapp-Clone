import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus, Sparkles } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { StatusComposerModal } from '@/components/status/StatusComposerModal';
import { StatusViewerModal } from '@/components/status/StatusViewerModal';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { useAuth } from '@/context/AuthContext';
import {
  onStatusCreated,
  onStatusDeleted,
  onStatusViewed,
} from '@/services/socketService';
import {
  deleteStatus,
  fetchStatuses,
  markStatusViewed,
  StatusItem,
  StatusUserBucket,
} from '@/services/statusService';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatMessageTime } from '@/utils/formatters';

interface ViewerSession {
  mode: 'mine' | 'friend';
  friendUserId?: string;
  initialIndex: number;
}

const getStatusPreviewLabel = (status: StatusItem): string => {
  if (status.type === 'image') {
    return status.text ? `📷 ${status.text}` : '📷 Photo';
  }
  return status.text;
};

export default function StatusScreen() {
  const { user, token } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const showToast = useToastStore((s) => s.showToast);

  const [myStatuses, setMyStatuses] = useState<StatusItem[]>([]);
  const [updates, setUpdates] = useState<StatusUserBucket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [viewerSession, setViewerSession] = useState<ViewerSession | null>(null);

  const currentUserId = user?.id || user?._id || '';
  const myName = user?.fullName || user?.name || 'You';

  const loadStatuses = useCallback(async () => {
    if (!token) {
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    const res = await fetchStatuses(token);
    if (res.success && res.data) {
      setMyStatuses(res.data.myStatuses);
      setUpdates(res.data.updates);
    }
    setIsLoading(false);
    setIsRefreshing(false);
  }, [token]);

  useEffect(() => {
    logUserActivity('NAV', 'User opened Updates / Status tab');
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadStatuses();
    }, [loadStatuses]),
  );

  useEffect(() => {
    if (!token) return;

    const unsubCreated = onStatusCreated((incoming) => {
      if (!incoming?.id) return;
      if (incoming.userId === currentUserId) {
        setMyStatuses((prev) =>
          prev.some((s) => s.id === incoming.id) ? prev : [...prev, incoming],
        );
        return;
      }

      setUpdates((prev) => {
        const idx = prev.findIndex((b) => b.user.id === incoming.userId);
        if (idx === -1) {
          const newBucket: StatusUserBucket = {
            user: incoming.user,
            statuses: [incoming],
            latestAt: incoming.createdAt,
            hasUnviewed: true,
          };
          return [newBucket, ...prev];
        }

        const existing = prev[idx];
        if (existing.statuses.some((s) => s.id === incoming.id)) {
          return prev;
        }
        const updatedBucket: StatusUserBucket = {
          ...existing,
          user: incoming.user || existing.user,
          statuses: [...existing.statuses, incoming],
          latestAt: incoming.createdAt || existing.latestAt,
          hasUnviewed: true,
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updatedBucket, ...rest];
      });
    });

    const unsubDeleted = onStatusDeleted(({ statusId, userId }) => {
      if (userId === currentUserId) {
        setMyStatuses((prev) => prev.filter((s) => s.id !== statusId));
        return;
      }

      setUpdates((prev) =>
        prev
          .map((bucket) => {
            if (bucket.user.id !== userId) return bucket;
            const remaining = bucket.statuses.filter((s) => s.id !== statusId);
            if (remaining.length === 0) return null;
            return {
              ...bucket,
              statuses: remaining,
              latestAt: remaining[remaining.length - 1]?.createdAt || bucket.latestAt,
              hasUnviewed: remaining.some((s) => !s.hasViewed),
            };
          })
          .filter((b): b is StatusUserBucket => Boolean(b)),
      );
    });

    const unsubViewed = onStatusViewed(({ statusId, viewsCount, viewer }) => {
      setMyStatuses((prev) =>
        prev.map((status) => {
          if (status.id !== statusId) return status;
          const alreadyListed = status.viewers.some(
            (v) => v.userId === viewer.userId,
          );
          const nextViewers = alreadyListed
            ? status.viewers
            : [viewer, ...status.viewers];
          return {
            ...status,
            viewers: nextViewers,
            viewsCount: Math.max(viewsCount, nextViewers.length),
          };
        }),
      );
    });

    return () => {
      unsubCreated();
      unsubDeleted();
      unsubViewed();
    };
  }, [token, currentUserId]);

  const handleStatusPosted = (created: StatusItem) => {
    setMyStatuses((prev) =>
      prev.some((s) => s.id === created.id) ? prev : [...prev, created],
    );
  };

  const handleMarkViewed = useCallback(
    async (statusId: string) => {
      setUpdates((prev) =>
        prev.map((bucket) => {
          const hasMatch = bucket.statuses.some((s) => s.id === statusId);
          if (!hasMatch) return bucket;
          const nextStatuses = bucket.statuses.map((s) =>
            s.id === statusId ? { ...s, hasViewed: true } : s,
          );
          return {
            ...bucket,
            statuses: nextStatuses,
            hasUnviewed: nextStatuses.some((s) => !s.hasViewed),
          };
        }),
      );
      await markStatusViewed(statusId, token);
    },
    [token],
  );

  const handleDeleteMyStatus = async (statusId: string) => {
    const res = await deleteStatus(statusId, token);
    if (!res.success) {
      showToast({
        title: 'Delete Failed',
        subtitle: res.message || 'Could not delete status.',
        variant: 'error',
      });
      return;
    }

    setMyStatuses((prev) => {
      const next = prev.filter((s) => s.id !== statusId);
      if (next.length === 0) {
        setViewerSession(null);
      }
      return next;
    });
    showToast({
      title: 'Status Deleted',
      variant: 'info',
    });
  };

  const handleOpenMyStatus = () => {
    if (myStatuses.length > 0) {
      setViewerSession({ mode: 'mine', initialIndex: 0 });
    } else {
      setIsComposerOpen(true);
    }
  };

  const handleOpenFriendBucket = (bucket: StatusUserBucket) => {
    const firstUnviewedIdx = bucket.statuses.findIndex((s) => !s.hasViewed);
    setViewerSession({
      mode: 'friend',
      friendUserId: bucket.user.id,
      initialIndex: firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0,
    });
  };

  const latestMine =
    myStatuses.length > 0 ? myStatuses[myStatuses.length - 1] : null;
  const activeFriendBucket =
    viewerSession?.mode === 'friend'
      ? updates.find((b) => b.user.id === viewerSession.friendUserId) || null
      : null;
  const viewerStatuses =
    viewerSession?.mode === 'mine'
      ? myStatuses
      : activeFriendBucket?.statuses || [];

  const recentUpdates = updates.filter((b) => b.hasUnviewed);
  const viewedUpdates = updates.filter((b) => !b.hasUnviewed);

  const renderUpdateCard = (bucket: StatusUserBucket, idx: number) => {
    const latest = bucket.statuses[bucket.statuses.length - 1];
    return (
      <Animated.View
        key={bucket.user.id}
        entering={FadeInDown.duration(220).delay(idx * 45)}
      >
        <Pressable
          onPress={() => handleOpenFriendBucket(bucket)}
          style={({ pressed }) => [
            pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
          ]}
        >
          <GlassCard padding={spacing.md}>
            <View style={[styles.storyRow, { gap: spacing.md }]}>
              <Avatar
                name={bucket.user.fullName}
                avatarUrl={bucket.user.avatarUrl}
                size={54}
                hasUnreadRing={bucket.hasUnviewed}
              />
              <View style={{ flex: 1 }}>
                <View style={styles.storyTop}>
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: colors.text.primary },
                    ]}
                    numberOfLines={1}
                  >
                    {bucket.user.fullName}
                  </Text>
                  <Text
                    style={[typography.micro, { color: colors.text.muted }]}
                  >
                    {formatMessageTime(bucket.latestAt)}
                  </Text>
                </View>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.secondary, marginTop: 3 },
                  ]}
                  numberOfLines={1}
                >
                  {latest ? getStatusPreviewLabel(latest) : ''}
                </Text>
              </View>
            </View>
          </GlassCard>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadStatuses();
            }}
            tintColor={colors.accent.primary}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.md) + 100,
          gap: spacing.lg,
        }}
      >
        <View style={styles.header}>
          <View>
            <Text style={[typography.display, { color: colors.text.primary }]}>
              Status
            </Text>
            <Text style={[typography.caption, { color: colors.text.secondary }]}>
              Moments & live updates from your circle
            </Text>
          </View>
          <LinearGradient
            colors={colors.accent.gradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.orbBadge, shadows.glow, { borderRadius: radius.md }]}
          >
            <Sparkles size={18} color={colors.text.onAccent} />
          </LinearGradient>
        </View>

        {/* My Status Card */}
        <Animated.View entering={FadeInDown.duration(220)}>
          <GlassCard elevated padding={spacing.md}>
            <View style={[styles.storyRow, { gap: spacing.md }]}>
              <Pressable
                onPress={handleOpenMyStatus}
                style={({ pressed }) => [
                  styles.myStatusMain,
                  { gap: spacing.md },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityLabel="My Status"
              >
                <View style={{ position: 'relative' }}>
                  <Avatar
                    name={myName}
                    avatarUrl={user?.avatarUrl}
                    size={56}
                    hasUnreadRing={myStatuses.length > 0}
                  />
                  {myStatuses.length === 0 ? (
                    <LinearGradient
                      colors={colors.accent.gradient}
                      style={[
                        styles.addBadge,
                        {
                          borderRadius: radius.full,
                          borderColor: colors.bg.secondary,
                        },
                      ]}
                    >
                      <Plus size={12} color={colors.text.onAccent} />
                    </LinearGradient>
                  ) : null}
                </View>

                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: colors.text.primary },
                    ]}
                  >
                    My Status
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text.muted, marginTop: 2 },
                    ]}
                    numberOfLines={1}
                  >
                    {latestMine
                      ? `${myStatuses.length} update${myStatuses.length > 1 ? 's' : ''} • ${formatMessageTime(latestMine.createdAt) || 'Just now'}`
                      : 'Tap to add a photo or text update'}
                  </Text>
                </View>
              </Pressable>

              <IconButton
                icon={<Plus size={18} color={colors.text.primary} />}
                onPress={() => setIsComposerOpen(true)}
                accessibilityLabel="Add new status"
              />
            </View>
          </GlassCard>
        </Animated.View>

        {isLoading ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="small" color={colors.accent.primary} />
          </View>
        ) : updates.length === 0 ? (
          <GlassCard padding={spacing.lg}>
            <Text
              style={[
                typography.caption,
                { color: colors.text.muted, textAlign: 'center' },
              ]}
            >
              No friend status updates yet. Updates disappear after 24 hours.
            </Text>
          </GlassCard>
        ) : (
          <>
            {recentUpdates.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <Text
                  style={[
                    typography.micro,
                    {
                      color: colors.text.muted,
                      letterSpacing: 1.4,
                      fontWeight: '700',
                    },
                  ]}
                >
                  RECENT UPDATES
                </Text>
                {recentUpdates.map((bucket, idx) => renderUpdateCard(bucket, idx))}
              </View>
            ) : null}

            {viewedUpdates.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <Text
                  style={[
                    typography.micro,
                    {
                      color: colors.text.muted,
                      letterSpacing: 1.4,
                      fontWeight: '700',
                    },
                  ]}
                >
                  VIEWED UPDATES
                </Text>
                {viewedUpdates.map((bucket, idx) => renderUpdateCard(bucket, idx))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      <StatusComposerModal
        visible={isComposerOpen}
        token={token}
        onClose={() => setIsComposerOpen(false)}
        onStatusPosted={handleStatusPosted}
      />

      {viewerSession && viewerStatuses.length > 0 ? (
        <StatusViewerModal
          visible
          ownerName={
            viewerSession.mode === 'mine'
              ? myName
              : activeFriendBucket?.user.fullName || 'Status'
          }
          ownerAvatar={
            viewerSession.mode === 'mine'
              ? user?.avatarUrl
              : activeFriendBucket?.user.avatarUrl
          }
          isMine={viewerSession.mode === 'mine'}
          statuses={viewerStatuses}
          initialIndex={viewerSession.initialIndex}
          onClose={() => setViewerSession(null)}
          onMarkViewed={handleMarkViewed}
          onDeleteStatus={handleDeleteMyStatus}
        />
      ) : null}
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
  orbBadge: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  myStatusMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  addBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: {
    paddingVertical: 24,
    alignItems: 'center',
  },
});
