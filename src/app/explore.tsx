import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from 'expo-router';
import {
  Camera,
  ChevronDown,
  ChevronRight,
  CircleDot,
  PenLine,
  Plus,
} from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { StatusComposerModal } from '@/components/status/StatusComposerModal';
import { StatusViewerModal } from '@/components/status/StatusViewerModal';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { useAuth } from '@/context/AuthContext';
import { useAuroraPress } from '@/hooks/useAuroraPress';
import { resolveMediaUrl } from '@/services/messageService';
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

const STORY_RING_GRADIENT = ['#25D366', '#128C7E', '#075E54'] as const;

interface MyStatusRingProps {
  firstStatus: StatusItem;
  count: number;
  ringColor: string;
  size?: number;
}

const MyStatusRing: React.FC<MyStatusRingProps> = ({
  firstStatus,
  count,
  ringColor,
  size = 58,
}) => {
  const strokeWidth = 2.5;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const center = size / 2;
  const innerSize = size - strokeWidth * 2 - 4;
  const resolvedMedia = resolveMediaUrl(firstStatus.mediaUrl);
  const bgColors: readonly [string, string] =
    Array.isArray(firstStatus.backgroundColors) &&
    firstStatus.backgroundColors.length >= 2
      ? [firstStatus.backgroundColors[0], firstStatus.backgroundColors[1]]
      : ['#075E54', '#128C7E'];

  const gapPx =
    count <= 1 ? 0 : Math.min(7, Math.max(3, (circumference / count) * 0.35));
  const dashPx =
    count <= 1
      ? circumference
      : Math.max(1.5, (circumference - count * gapPx) / count - strokeWidth);

  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
      }}
    >
      <Svg
        width={size}
        height={size}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        {count <= 1 ? (
          <Circle
            cx={center}
            cy={center}
            r={r}
            stroke={ringColor}
            strokeWidth={strokeWidth}
            fill="none"
          />
        ) : (
          Array.from({ length: count }, (_, i) => (
            <Circle
              key={i}
              cx={center}
              cy={center}
              r={r}
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${dashPx} ${circumference}`}
              rotation={-90 + (i * 360) / count}
              origin={`${center}, ${center}`}
              fill="none"
            />
          ))
        )}
      </Svg>

      {firstStatus.type === 'image' && resolvedMedia ? (
        <Image
          source={{ uri: resolvedMedia }}
          style={{
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
          }}
          contentFit="cover"
        />
      ) : (
        <LinearGradient
          colors={bgColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            width: innerSize,
            height: innerSize,
            borderRadius: innerSize / 2,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 5,
          }}
        >
          <Text
            style={{
              color: '#FFFFFF',
              fontSize: 8.5,
              lineHeight: 10,
              fontWeight: '700',
              textAlign: 'center',
            }}
            numberOfLines={2}
          >
            {firstStatus.text}
          </Text>
        </LinearGradient>
      )}
    </View>
  );
};

export default function StatusScreen() {
  const insets = useSafeAreaInsets();
  const { user, token } = useAuth();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const showToast = useToastStore((s) => s.showToast);

  const [myStatuses, setMyStatuses] = useState<StatusItem[]>([]);
  const [updates, setUpdates] = useState<StatusUserBucket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isViewedExpanded, setIsViewedExpanded] = useState(false);
  const [viewerSession, setViewerSession] = useState<ViewerSession | null>(
    null,
  );

  const fabPress = useAuroraPress(0.92, 0.9);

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
              latestAt:
                remaining[remaining.length - 1]?.createdAt || bucket.latestAt,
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

  const handleOpenComposer = () => {
    Haptics.selectionAsync().catch(() => { });
    setIsComposerOpen(true);
  };

  const handleOpenMyStatus = () => {
    Haptics.selectionAsync().catch(() => { });
    if (myStatuses.length > 0) {
      setViewerSession({ mode: 'mine', initialIndex: 0 });
    } else {
      setIsComposerOpen(true);
    }
  };

  const handleOpenFriendBucket = (bucket: StatusUserBucket) => {
    Haptics.selectionAsync().catch(() => { });
    const firstUnviewedIdx = bucket.statuses.findIndex((s) => !s.hasViewed);
    setViewerSession({
      mode: 'friend',
      friendUserId: bucket.user.id,
      initialIndex: firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0,
    });
  };

  const firstMine = myStatuses.length > 0 ? myStatuses[0] : null;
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

  const recentUpdates = useMemo(
    () => updates.filter((b) => b.hasUnviewed),
    [updates],
  );
  const viewedUpdates = useMemo(
    () => updates.filter((b) => !b.hasUnviewed),
    [updates],
  );

  const headerSubtitle =
    recentUpdates.length > 0
      ? `${recentUpdates.length} new story update${recentUpdates.length === 1 ? '' : 's'} • 24h`
      : 'Moments that disappear in 24h';

  const renderUpdateRow = (
    bucket: StatusUserBucket,
    idx: number,
    isLast: boolean,
  ) => {
    const timeLabel = formatMessageTime(bucket.latestAt) || 'Just now';

    return (
      <Animated.View
        key={bucket.user.id}
        entering={FadeInDown.duration(180).delay(Math.min(idx, 8) * 32)}
      >
        <Pressable
          onPress={() => handleOpenFriendBucket(bucket)}
          style={({ pressed }) => [
            styles.updateRow,
            {
              backgroundColor: pressed ? colors.bg.tertiary : 'transparent',
              paddingHorizontal: spacing.md + 2,
              paddingVertical: spacing.md,
              borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
              borderBottomColor: colors.border.subtle,
              gap: spacing.md,
            },
          ]}
        >
          <Avatar
            name={bucket.user.fullName}
            avatarUrl={bucket.user.avatarUrl}
            size={56}
            ringGradient={
              bucket.hasUnviewed ? STORY_RING_GRADIENT : undefined
            }
            ringColor={!bucket.hasUnviewed ? colors.border.medium : undefined}
          />

          <View style={{ flex: 1 }}>
            <View style={styles.storyTop}>
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.text.primary, flex: 1 },
                ]}
                numberOfLines={1}
              >
                {bucket.user.fullName}
              </Text>
            </View>

            <View style={styles.storyMetaRow}>
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.secondary, flex: 1 },
                ]}
                numberOfLines={1}
              >
                {timeLabel}
              </Text>
            </View>
          </View>
        </Pressable>
      </Animated.View>
    );
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <View
        style={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.xs,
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
          Updates
        </Text>
        <Text
          style={[
            typography.micro,
            { color: colors.text.secondary, marginTop: 2 },
          ]}
        >
          {headerSubtitle}
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              setIsRefreshing(true);
              loadStatuses();
            }}
            colors={[colors.accent.primary, colors.accent.bright]}
            tintColor={colors.accent.primary}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.md) + 110,
          gap: spacing.lg,
        }}
      >
        {/* My Status Section */}
        <Animated.View entering={FadeInDown.duration(180)}>
          <GlassCard elevated padding={spacing.md + 2}>
            <View style={[styles.storyRow, { gap: spacing.md }]}>
              <Pressable
                onPress={handleOpenMyStatus}
                style={({ pressed }) => [
                  styles.myStatusMain,
                  { gap: spacing.md },
                  pressed && { opacity: 0.86 },
                ]}
                accessibilityLabel="My Status"
              >
                <View style={{ position: 'relative' }}>
                  {firstMine ? (
                    <MyStatusRing
                      firstStatus={firstMine}
                      count={myStatuses.length}
                      ringColor={colors.accent.bright}
                      size={58}
                    />
                  ) : (
                    <>
                      <Avatar
                        name={myName}
                        avatarUrl={user?.avatarUrl}
                        size={58}
                        ringColor={colors.border.subtle}
                      />
                      <Pressable
                        onPress={handleOpenComposer}
                        hitSlop={6}
                        style={[
                          styles.addBadge,
                          {
                            backgroundColor: colors.accent.bright,
                            borderRadius: radius.full,
                            borderColor: colors.bg.secondary,
                          },
                        ]}
                        accessibilityLabel="Create status"
                      >
                        <Plus
                          size={12}
                          color={colors.text.onAccent}
                          strokeWidth={3}
                        />
                      </Pressable>
                    </>
                  )}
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
                      { color: colors.text.secondary, marginTop: 3 },
                    ]}
                    numberOfLines={1}
                  >
                    {latestMine
                      ? formatMessageTime(latestMine.createdAt) || 'Just now'
                      : 'Tap to share a photo or text update'}
                  </Text>
                </View>
              </Pressable>

              <IconButton
                icon={<Camera size={19} color={colors.icon.accent} />}
                variant="tint"
                size={38}
                onPress={handleOpenComposer}
                accessibilityLabel="Add photo or text status"
              />
            </View>
          </GlassCard>
        </Animated.View>

        {/* Horizontal Story Ring Carousel (unviewed stories only) */}
        {recentUpdates.length > 0 ? (
          <Animated.View
            entering={FadeInDown.duration(200).delay(30)}
            style={{ gap: spacing.xs + 2 }}
          >
            <View style={styles.sectionHeaderRow}>
              <Text
                style={[
                  typography.micro,
                  {
                    color: colors.text.secondary,
                    letterSpacing: 1.1,
                    fontWeight: '700',
                    marginLeft: spacing.xs,
                  },
                ]}
              >
                STORIES
              </Text>
              <Text style={[typography.micro, { color: colors.text.muted }]}>
                {recentUpdates.length} active
              </Text>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: spacing.md,
                paddingVertical: spacing.xs,
                paddingHorizontal: 2,
              }}
            >
              {recentUpdates.map((bucket) => (
                <Pressable
                  key={`strip-${bucket.user.id}`}
                  onPress={() => handleOpenFriendBucket(bucket)}
                  style={({ pressed }) => [
                    styles.storyTile,
                    pressed && { transform: [{ scale: 0.95 }], opacity: 0.9 },
                  ]}
                >
                  <View style={{ position: 'relative' }}>
                    <Avatar
                      name={bucket.user.fullName}
                      avatarUrl={bucket.user.avatarUrl}
                      size={66}
                      ringGradient={
                        bucket.hasUnviewed ? STORY_RING_GRADIENT : undefined
                      }
                      ringColor={
                        !bucket.hasUnviewed ? colors.border.medium : undefined
                      }
                    />
                    {bucket.statuses.length > 1 ? (
                      <View
                        style={[
                          styles.storyCountDot,
                          {
                            backgroundColor: bucket.hasUnviewed
                              ? colors.accent.primary
                              : colors.bg.tertiary,
                            borderColor: colors.bg.primary,
                            borderRadius: radius.full,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            {
                              color: bucket.hasUnviewed
                                ? colors.text.onAccent
                                : colors.text.secondary,
                              fontSize: 9.5,
                              lineHeight: 11,
                              fontWeight: '700',
                            },
                          ]}
                        >
                          {bucket.statuses.length}
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <Text
                    style={[
                      typography.micro,
                      {
                        color: bucket.hasUnviewed
                          ? colors.text.primary
                          : colors.text.secondary,
                        marginTop: spacing.xs + 2,
                        fontWeight: bucket.hasUnviewed ? '600' : '500',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {bucket.user.fullName.split(' ')[0]}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Animated.View>
        ) : null}

        {isLoading ? (
          <LoadingState message="Loading updates..." />
        ) : updates.length === 0 ? (
          <EmptyState
            icon={<CircleDot size={28} color={colors.icon.accent} />}
            title="No status updates yet"
            description="Share a photo or note with your contacts, or pull down to refresh for new updates."
            actionLabel="Create Status"
            onAction={handleOpenComposer}
          />
        ) : (
          <>
            {recentUpdates.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <View style={styles.sectionHeaderRow}>
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: colors.text.secondary,
                        letterSpacing: 1.1,
                        fontWeight: '700',
                        marginLeft: spacing.xs,
                      },
                    ]}
                  >
                    RECENT UPDATES
                  </Text>
                  <View
                    style={[
                      styles.sectionCountBadge,
                      {
                        backgroundColor: colors.accent.brightSoft,
                        borderRadius: radius.full,
                        paddingHorizontal: 8,
                        paddingVertical: 2,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        typography.micro,
                        {
                          color: colors.accent.primary,
                          fontWeight: '700',
                          fontSize: 10.5,
                        },
                      ]}
                    >
                      {recentUpdates.length}
                    </Text>
                  </View>
                </View>

                <GlassCard padding={0}>
                  {recentUpdates.map((bucket, idx) =>
                    renderUpdateRow(
                      bucket,
                      idx,
                      idx === recentUpdates.length - 1,
                    ),
                  )}
                </GlassCard>
              </View>
            ) : null}

            {viewedUpdates.length > 0 ? (
              <View style={{ gap: spacing.sm }}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => { });
                    setIsViewedExpanded((prev) => !prev);
                  }}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.sectionHeaderRow,
                    { paddingVertical: 4 },
                    pressed && { opacity: 0.7 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={
                    isViewedExpanded
                      ? 'Hide viewed updates'
                      : 'Show viewed updates'
                  }
                >
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: colors.text.secondary,
                        letterSpacing: 1.1,
                        fontWeight: '700',
                        marginLeft: spacing.xs,
                      },
                    ]}
                  >
                    VIEWED UPDATES
                  </Text>
                  {isViewedExpanded ? (
                    <ChevronDown size={16} color={colors.icon.secondary} />
                  ) : (
                    <ChevronRight size={16} color={colors.icon.secondary} />
                  )}
                </Pressable>

                {isViewedExpanded ? (
                  <GlassCard padding={0}>
                    {viewedUpdates.map((bucket, idx) =>
                      renderUpdateRow(
                        bucket,
                        idx,
                        idx === viewedUpdates.length - 1,
                      ),
                    )}
                  </GlassCard>
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Floating Add Status Button */}
      <Animated.View
        style={[
          fabPress.animatedStyle,
          styles.fabWrap,
          {
            bottom: Math.max(insets.bottom, 10) + 74,
            right: spacing.lg,
          },
        ]}
      >
        <Pressable
          onPress={handleOpenComposer}
          onPressIn={fabPress.onPressIn}
          onPressOut={fabPress.onPressOut}
          style={[
            styles.fab,
            shadows.glow,
            {
              backgroundColor: colors.accent.primary,
              borderRadius: radius.lg,
            },
          ]}
          accessibilityLabel="Post new status"
        >
          <PenLine size={22} color={colors.text.onAccent} />
        </Pressable>
      </Animated.View>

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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionCountBadge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyTile: {
    width: 72,
    alignItems: 'center',
  },
  storyCountDot: {
    position: 'absolute',
    right: -1,
    top: -1,
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderWidth: 2,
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
  updateRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  storyMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  addBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 22,
    height: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabWrap: {
    position: 'absolute',
    zIndex: 20,
  },
  fab: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
