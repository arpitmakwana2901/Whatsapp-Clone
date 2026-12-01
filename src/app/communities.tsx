import React, { useEffect } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Users } from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { mockCommunities } from '@/data/mockChats';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { GlassCard } from '@/components/ui/GlassCard';
import { logUserActivity } from '@/utils/activityLogger';

export default function CommunitiesScreen() {
  const insets = useSafeAreaInsets();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();

  useEffect(() => {
    logUserActivity('NAV', 'User opened Communities tab');
  }, []);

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
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.md,
          },
        ]}
      >
        <View>
          <Text style={[typography.display, { color: colors.text.primary }]}>
            Communities
          </Text>
          <Text style={[typography.caption, { color: colors.text.secondary }]}>
            Spaces & topic channels
          </Text>
        </View>
        <LinearGradient
          colors={colors.accent.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.orbBadge, shadows.glow, { borderRadius: radius.md }]}
        >
          <Users size={18} color={colors.text.onAccent} />
        </LinearGradient>
      </View>

      <FlatList
        data={mockCommunities}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.md) + 100,
          gap: spacing.md,
        }}
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.duration(220).delay(index * 50)}>
            <GlassCard elevated padding={spacing.lg}>
              <View style={[styles.row, { gap: spacing.md }]}>
                <Avatar
                  name={item.name}
                  size={56}
                  hasUnreadRing={item.unreadCount > 0}
                />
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
                    <Badge count={item.unreadCount} pulse={false} />
                  </View>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text.secondary, marginTop: 3 },
                    ]}
                    numberOfLines={2}
                  >
                    {item.description}
                  </Text>
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.accent.secondary, marginTop: spacing.xs },
                    ]}
                  >
                    {item.memberCount} members • Active {item.lastActivity}
                  </Text>
                </View>
              </View>
            </GlassCard>
          </Animated.View>
        )}
      />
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
