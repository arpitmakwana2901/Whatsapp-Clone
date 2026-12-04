import React, { useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus, Sparkles, X } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { mockStatusStories } from '@/data/mockChats';
import { useAuroraTheme } from '@/theme';
import { MockStatusStory } from '@/types/chat';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { logUserActivity } from '@/utils/activityLogger';

export default function StatusScreen() {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const [selectedStory, setSelectedStory] = useState<MockStatusStory | null>(
    null,
  );
  const [viewedIds, setViewedIds] = useState<string[]>([]);

  useEffect(() => {
    logUserActivity('NAV', 'User opened Updates / Status tab');
  }, []);

  const openStory = (story: MockStatusStory) => {
    setSelectedStory(story);
    if (!viewedIds.includes(story.id)) {
      setViewedIds((prev) => [...prev, story.id]);
    }
  };

  const myName = user?.fullName || user?.name || 'You';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground />

      <ScrollView
        showsVerticalScrollIndicator={false}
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
              <View style={{ position: 'relative' }}>
                <Avatar
                  name={myName}
                  avatarUrl={user?.avatarUrl}
                  size={56}
                  hasUnreadRing
                />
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
                >
                  Share a photo, note, or pulse update
                </Text>
              </View>
            </View>
          </GlassCard>
        </Animated.View>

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

        <View style={{ gap: spacing.sm }}>
          {mockStatusStories.map((story, idx) => {
            const isViewed = story.viewed || viewedIds.includes(story.id);
            return (
              <Animated.View
                key={story.id}
                entering={FadeInDown.duration(220).delay(idx * 45)}
              >
                <Pressable onPress={() => openStory(story)}>
                  <GlassCard padding={spacing.md}>
                    <View style={[styles.storyRow, { gap: spacing.md }]}>
                      <Avatar
                        name={story.name}
                        size={54}
                        hasUnreadRing={!isViewed}
                        accentGradient={story.accentPair}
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
                            {story.name}
                          </Text>
                          <Text
                            style={[
                              typography.micro,
                              { color: colors.text.muted },
                            ]}
                          >
                            {story.timestamp}
                          </Text>
                        </View>
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.text.secondary, marginTop: 3 },
                          ]}
                          numberOfLines={1}
                        >
                          {story.caption}
                        </Text>
                      </View>
                    </View>
                  </GlassCard>
                </Pressable>
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>

      {/* Story Viewer Modal */}
      <Modal
        visible={Boolean(selectedStory)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedStory(null)}
      >
        <SafeAreaView
          style={[styles.storyModal, { backgroundColor: colors.bg.primary }]}
        >
          <AuroraBackground />
          <View
            style={[
              styles.storyModalHeader,
              { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
            ]}
          >
            <View style={[styles.storyRow, { gap: spacing.md, flex: 1 }]}>
              <Avatar
                name={selectedStory?.name}
                size={44}
                accentGradient={selectedStory?.accentPair}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    typography.bodySemiBold,
                    { color: colors.text.primary },
                  ]}
                >
                  {selectedStory?.name}
                </Text>
                <Text style={[typography.micro, { color: colors.text.muted }]}>
                  {selectedStory?.timestamp}
                </Text>
              </View>
            </View>
            <IconButton
              icon={<X size={20} color={colors.text.primary} />}
              onPress={() => setSelectedStory(null)}
            />
          </View>

          <View style={[styles.storyContent, { padding: spacing.xxl }]}>
            <LinearGradient
              colors={selectedStory?.accentPair ?? colors.accent.gradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[
                styles.storyCard,
                shadows.glow,
                { borderRadius: radius.xl, padding: spacing.xxl },
              ]}
            >
              <Text
                style={[
                  typography.h1,
                  { color: colors.text.onAccent, textAlign: 'center' },
                ]}
              >
                {selectedStory?.caption}
              </Text>
            </LinearGradient>
          </View>
        </SafeAreaView>
      </Modal>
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
  storyModal: {
    flex: 1,
  },
  storyModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  storyContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  storyCard: {
    width: '100%',
    minHeight: 260,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
