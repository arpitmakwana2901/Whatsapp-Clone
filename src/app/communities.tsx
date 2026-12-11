import * as Haptics from 'expo-haptics';
import {
  Check,
  ChevronRight,
  Hash,
  Megaphone,
  Users,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { GlassCard } from '@/components/ui/GlassCard';
import { AppButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SearchBar } from '@/components/ui/SearchBar';
import { mockCommunities } from '@/data/mockChats';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';
import { MockCommunityGroup } from '@/types/chat';
import { logUserActivity } from '@/utils/activityLogger';

export default function CommunitiesScreen() {
  const insets = useSafeAreaInsets();
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const showToast = useToastStore((s) => s.showToast);

  const [searchQuery, setSearchQuery] = useState('');
  const [joinedIds, setJoinedIds] = useState<string[]>(['comm-1']);
  const [selectedCommunity, setSelectedCommunity] =
    useState<MockCommunityGroup | null>(null);

  useEffect(() => {
    logUserActivity('NAV', 'User opened Communities tab');
  }, []);

  const filteredCommunities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return mockCommunities;
    return mockCommunities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.tag.toLowerCase().includes(q),
    );
  }, [searchQuery]);

  const handleToggleJoin = (community: MockCommunityGroup) => {
    Haptics.selectionAsync().catch(() => { });
    const isJoined = joinedIds.includes(community.id);
    setJoinedIds((prev) =>
      isJoined
        ? prev.filter((id) => id !== community.id)
        : [...prev, community.id],
    );
    showToast({
      title: isJoined ? `Left ${community.name}` : `Joined ${community.name}`,
      variant: isJoined ? 'info' : 'success',
    });
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      <ScreenHeader
        title="Communities"
        subtitle={`${mockCommunities.length} active spaces`}
        showDivider={false}
      />

      <View
        style={[
          styles.searchWrap,
          {
            backgroundColor: colors.bg.secondary,
            borderBottomColor: colors.border.subtle,
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.md,
          },
        ]}
      >
        <SearchBar
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search communities or topics..."
        />
      </View>

      <FlatList
        data={filteredCommunities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: spacing.lg,
          paddingTop: spacing.md,
          paddingBottom: spacing.xxl,
          gap: spacing.md,
        }}
        ListEmptyComponent={() => (
          <EmptyState
            icon={<Users size={28} color={colors.icon.accent} />}
            title="No communities found"
            description={`No community matches "${searchQuery}"`}
          />
        )}
        renderItem={({ item, index }) => {
          const isJoined = joinedIds.includes(item.id);
          const avatarBg = item.accentColor || colors.accent.primary;

          return (
            <Animated.View entering={FadeInDown.duration(180).delay(index * 45)}>
              <GlassCard padding={spacing.lg}>
                <View style={[styles.topRow, { gap: spacing.md }]}>
                  <View
                    style={[
                      styles.communityAvatar,
                      {
                        backgroundColor: avatarBg,
                        borderRadius: radius.md + 2,
                      },
                    ]}
                  >
                    <Users size={24} color={colors.text.onAccent} />
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[
                          typography.bodySemiBold,
                          { color: colors.text.primary, flex: 1 },
                        ]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      <Badge count={item.unreadCount} size="sm" />
                    </View>

                    <View style={[styles.metaRow, { gap: spacing.xs + 2 }]}>
                      <View
                        style={[
                          styles.tagPill,
                          {
                            backgroundColor: colors.accent.primarySoft,
                            borderRadius: radius.full,
                            paddingHorizontal: spacing.sm,
                            paddingVertical: 2,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            { color: colors.accent.primary, fontWeight: '600' },
                          ]}
                        >
                          {item.tag}
                        </Text>
                      </View>
                      <Text
                        style={[
                          typography.micro,
                          { color: colors.text.secondary },
                        ]}
                      >
                        {item.memberCount} members • {item.lastActivity}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.secondary, marginTop: spacing.sm + 2 },
                  ]}
                  numberOfLines={2}
                >
                  {item.description}
                </Text>

                {item.announcementPreview ? (
                  <View
                    style={[
                      styles.announcementBox,
                      {
                        backgroundColor: colors.bg.tertiary,
                        borderColor: colors.border.subtle,
                        borderRadius: radius.md,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm + 2,
                        marginTop: spacing.md,
                        gap: spacing.sm,
                      },
                    ]}
                  >
                    <Megaphone size={15} color={colors.icon.accent} />
                    <Text
                      style={[
                        typography.micro,
                        { color: colors.text.primary, flex: 1, lineHeight: 16 },
                      ]}
                      numberOfLines={2}
                    >
                      {item.announcementPreview}
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.actionsRow, { marginTop: spacing.md, gap: spacing.sm }]}>
                  <Pressable
                    onPress={() => handleToggleJoin(item)}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: isJoined
                          ? colors.accent.primarySoft
                          : colors.accent.primary,
                        borderRadius: radius.full,
                        paddingVertical: spacing.xs + 4,
                        paddingHorizontal: spacing.lg,
                        gap: 6,
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    {isJoined ? (
                      <Check size={14} color={colors.icon.accent} />
                    ) : null}
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: isJoined
                            ? colors.accent.primary
                            : colors.text.onAccent,
                          fontWeight: '700',
                        },
                      ]}
                    >
                      {isJoined ? 'Joined' : 'Join'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => setSelectedCommunity(item)}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.bg.tertiary,
                        borderColor: colors.border.subtle,
                        borderWidth: 1,
                        borderRadius: radius.full,
                        paddingVertical: spacing.xs + 4,
                        paddingHorizontal: spacing.lg,
                        gap: 4,
                      },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.primary, fontWeight: '600' },
                      ]}
                    >
                      Open
                    </Text>
                    <ChevronRight size={14} color={colors.icon.secondary} />
                  </Pressable>
                </View>
              </GlassCard>
            </Animated.View>
          );
        }}
      />

      {/* Community Detail Modal */}
      <Modal
        visible={Boolean(selectedCommunity)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedCommunity(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSelectedCommunity(null)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingHorizontal: spacing.lg,
                paddingTop: spacing.md,
                paddingBottom: Math.max(insets.bottom, spacing.xl),
                gap: spacing.md,
              },
            ]}
          >
            <View
              style={[
                styles.sheetHandle,
                { backgroundColor: colors.border.medium, borderRadius: radius.full },
              ]}
            />

            {selectedCommunity ? (
              <>
                <View style={[styles.modalHeader, { gap: spacing.md }]}>
                  <View
                    style={[
                      styles.communityAvatar,
                      {
                        backgroundColor:
                          selectedCommunity.accentColor || colors.accent.primary,
                        borderRadius: radius.md + 2,
                      },
                    ]}
                  >
                    <Users size={22} color={colors.text.onAccent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[typography.h2, { color: colors.text.primary }]}
                    >
                      {selectedCommunity.name}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.secondary },
                      ]}
                    >
                      {selectedCommunity.memberCount} members •{' '}
                      {selectedCommunity.tag}
                    </Text>
                  </View>
                  <IconButton
                    icon={<X size={18} color={colors.icon.secondary} />}
                    size={34}
                    onPress={() => setSelectedCommunity(null)}
                  />
                </View>

                <Text style={[typography.body, { color: colors.text.secondary }]}>
                  {selectedCommunity.description}
                </Text>

                {selectedCommunity.announcementPreview ? (
                  <View
                    style={[
                      styles.announcementBox,
                      {
                        backgroundColor: colors.bg.tertiary,
                        borderColor: colors.border.subtle,
                        borderRadius: radius.md,
                        padding: spacing.md,
                        gap: spacing.sm,
                      },
                    ]}
                  >
                    <Megaphone size={16} color={colors.icon.accent} />
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          typography.micro,
                          {
                            color: colors.accent.primary,
                            fontWeight: '700',
                            marginBottom: 2,
                          },
                        ]}
                      >
                        LATEST ANNOUNCEMENT
                      </Text>
                      <Text
                        style={[
                          typography.caption,
                          { color: colors.text.primary },
                        ]}
                      >
                        {selectedCommunity.announcementPreview}
                      </Text>
                    </View>
                  </View>
                ) : null}

                {selectedCommunity.subgroups?.length ? (
                  <View style={{ gap: spacing.xs }}>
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
                      CHANNELS
                    </Text>
                    {selectedCommunity.subgroups.map((channel) => (
                      <View
                        key={channel}
                        style={[
                          styles.channelRow,
                          {
                            backgroundColor: colors.bg.tertiary,
                            borderRadius: radius.md,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm + 2,
                            gap: spacing.sm,
                          },
                        ]}
                      >
                        <Hash size={15} color={colors.icon.accentSecondary} />
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.text.primary, fontWeight: '600' },
                          ]}
                        >
                          {channel}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <AppButton
                  label={
                    joinedIds.includes(selectedCommunity.id)
                      ? 'Leave Community'
                      : 'Join Community'
                  }
                  variant={
                    joinedIds.includes(selectedCommunity.id)
                      ? 'outline'
                      : 'primary'
                  }
                  onPress={() => {
                    handleToggleJoin(selectedCommunity);
                    setSelectedCommunity(null);
                  }}
                />
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  searchWrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  communityAvatar: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  tagPill: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  announcementBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 20, 26, 0.54)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopWidth: 1,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    alignSelf: 'center',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  channelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
