import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneMissed,
  Video,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { mockCalls } from '@/data/mockChats';
import { useAuroraTheme } from '@/theme';
import { MockCallLog } from '@/types/chat';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GlassCard } from '@/components/ui/GlassCard';
import { IconButton } from '@/components/ui/IconButton';
import { logUserActivity } from '@/utils/activityLogger';

export default function CallsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    logUserActivity('NAV', 'User opened Calls tab');
  }, []);

  const triggerCallBanner = (item: MockCallLog) => {
    setNotice(
      `Starting encrypted ${item.callType} call with ${item.name}...`,
    );
    setTimeout(() => setNotice(null), 2200);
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
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            paddingBottom: spacing.md,
          },
        ]}
      >
        <View>
          <Text style={[typography.display, { color: colors.text.primary }]}>
            Calls
          </Text>
          <Text style={[typography.caption, { color: colors.text.secondary }]}>
            HD voice & video history
          </Text>
        </View>
        <LinearGradient
          colors={colors.accent.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.headerOrb, shadows.glow, { borderRadius: radius.md }]}
        >
          <Phone size={18} color={colors.text.onAccent} />
        </LinearGradient>
      </View>

      {notice ? (
        <View
          style={[
            styles.notice,
            {
              marginHorizontal: spacing.lg,
              marginBottom: spacing.sm,
              backgroundColor: colors.accent.primarySoft,
              borderColor: colors.accent.primary,
              borderRadius: radius.full,
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.sm,
            },
          ]}
        >
          <Text style={[typography.caption, { color: colors.text.primary }]}>
            {notice}
          </Text>
        </View>
      ) : null}

      <FlatList
        data={mockCalls}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: spacing.lg,
          paddingBottom: Math.max(insets.bottom, spacing.md) + 100,
          gap: spacing.sm,
        }}
        renderItem={({ item, index }) => {
          const isMissed = item.direction === 'missed';
          return (
            <Animated.View entering={FadeInDown.duration(220).delay(index * 45)}>
              <Pressable onPress={() => triggerCallBanner(item)}>
                <GlassCard padding={spacing.md}>
                  <View style={[styles.row, { gap: spacing.md }]}>
                    <Avatar
                      name={item.name}
                      size={52}
                      isOnline={item.isOnline}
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
                        {item.name}
                      </Text>
                      <View
                        style={[
                          styles.metaRow,
                          { gap: spacing.xs, marginTop: spacing.xs },
                        ]}
                      >
                        {item.direction === 'incoming' ? (
                          <ArrowDownLeft
                            size={14}
                            color={colors.status.success}
                          />
                        ) : item.direction === 'outgoing' ? (
                          <ArrowUpRight
                            size={14}
                            color={colors.accent.secondary}
                          />
                        ) : (
                          <PhoneMissed size={14} color={colors.status.error} />
                        )}
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.text.muted },
                          ]}
                        >
                          {item.timestamp}
                          {item.duration ? ` • ${item.duration}` : ' • Missed'}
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
                      onPress={() => triggerCallBanner(item)}
                      accessibilityLabel={`Call ${item.name}`}
                    />
                  </View>
                </GlassCard>
              </Pressable>
            </Animated.View>
          );
        }}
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
  headerOrb: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    borderWidth: 1,
    alignSelf: 'center',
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
