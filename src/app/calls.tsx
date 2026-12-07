import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { useAuth } from '@/context/AuthContext';
import { CallHistoryItem, fetchCallHistory } from '@/services/callService';
import { useCallStore } from '@/store/useCallStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatMessageTime } from '@/utils/formatters';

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
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const { token } = useAuth();
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);
  const callHistoryVersion = useCallStore((s) => s.callHistoryVersion);

  const [calls, setCalls] = useState<CallHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadCalls = useCallback(async () => {
    if (!token) return;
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

  const handleCallBack = (item: CallHistoryItem) => {
    if (!item.peer?.id) return;
    startOutgoingCall(item.peer, item.callType);
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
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
            paddingBottom: spacing.sm + 4,
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: colors.border.subtle,
            gap: spacing.md,
          },
        ]}
      >
        <IconButton
          icon={<ArrowLeft size={20} color={colors.text.primary} />}
          onPress={handleBack}
          accessibilityLabel="Back to chats"
        />
        <View style={styles.headerTitleCol}>
          <Text style={[typography.h1, { color: colors.text.primary }]}>
            Calls
          </Text>
          <Text style={[typography.micro, { color: colors.text.muted }]}>
            HD voice & video history
          </Text>
        </View>
        <LinearGradient
          colors={colors.accent.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.headerOrb, shadows.glow, { borderRadius: radius.full }]}
        >
          <Phone size={18} color={colors.text.onAccent} />
        </LinearGradient>
      </View>

      {isLoading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="large" color={colors.accent.primary} />
        </View>
      ) : (
        <FlatList
          data={calls}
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
            paddingTop: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.lg) + 24,
            gap: spacing.sm,
          }}
          ListEmptyComponent={
            <View style={styles.centerState}>
              <GlassCard padding={spacing.xl} style={styles.emptyCard}>
                <Phone size={28} color={colors.accent.secondary} />
                <Text
                  style={[
                    typography.h2,
                    { color: colors.text.primary, marginTop: spacing.md },
                  ]}
                >
                  No Calls Yet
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
                  Open any chat and tap the voice or video call icon to start calling.
                </Text>
              </GlassCard>
            </View>
          }
          renderItem={({ item, index }) => {
            const peerName = item.peer?.fullName || 'Unknown User';
            const isMissed = item.isMissed || item.status === 'missed';
            const timeLabel = formatMessageTime(item.initiatedAt);
            const statusSuffix = formatCallDurationLabel(item);

            return (
              <Animated.View entering={FadeInDown.duration(220).delay(index * 40)}>
                <Pressable onPress={() => handleCallBack(item)}>
                  <GlassCard padding={spacing.md}>
                    <View style={[styles.row, { gap: spacing.md }]}>
                      <Avatar
                        name={peerName}
                        avatarUrl={item.peer?.avatarUrl}
                        size={52}
                        hasUnreadRing={isMissed}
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
                            { gap: spacing.xs, marginTop: spacing.xs },
                          ]}
                        >
                          {isMissed ? (
                            <PhoneMissed size={14} color={colors.status.error} />
                          ) : item.direction === 'incoming' ? (
                            <ArrowDownLeft
                              size={14}
                              color={colors.status.success}
                            />
                          ) : (
                            <ArrowUpRight
                              size={14}
                              color={colors.accent.secondary}
                            />
                          )}
                          <Text
                            style={[
                              typography.caption,
                              { color: colors.text.muted },
                            ]}
                            numberOfLines={1}
                          >
                            {timeLabel} • {statusSuffix}
                          </Text>
                        </View>
                      </View>

                      <IconButton
                        icon={
                          item.callType === 'video' ? (
                            <Video size={18} color={colors.accent.secondary} />
                          ) : (
                            <Phone size={18} color={colors.accent.primary} />
                          )
                        }
                        size={40}
                        onPress={() => handleCallBack(item)}
                        accessibilityLabel={`Call ${peerName}`}
                      />
                    </View>
                  </GlassCard>
                </Pressable>
              </Animated.View>
            );
          }}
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
  },
  headerTitleCol: {
    flex: 1,
    gap: 2,
  },
  headerOrb: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  emptyCard: {
    alignItems: 'center',
    maxWidth: 320,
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
});
