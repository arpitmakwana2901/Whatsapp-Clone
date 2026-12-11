import React, { useCallback, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import {
  AURORA_TABS,
  TabBar,
  TabBarButton,
} from '@/components/ui/TabBar';
import { useAuth } from '@/context/AuthContext';
import { fetchConversationsSummary } from '@/services/messageService';
import { onReceiveMessage, onSocketConnect } from '@/services/socketService';
import { useChatStore } from '@/store/useChatStore';
import { useAuroraTheme } from '@/theme';

export default function AppTabs() {
  const pathname = usePathname();
  const { colors } = useAuroraTheme();
  const { token, user } = useAuth();
  const currentUserId = user?.id || (user as { _id?: string })?._id || '';
  const hiddenIds = useChatStore((s) => s.hiddenIds);
  const archivedIds = useChatStore((s) => s.archivedIds);
  const restoreHiddenChat = useChatStore((s) => s.restoreHiddenChat);
  const setTotalUnreadCount = useChatStore((s) => s.setTotalUnreadCount);

  const syncUnreadChatCount = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchConversationsSummary(token);
      if (res.success && Array.isArray(res.data)) {
        let unreadChats = 0;
        for (const conv of res.data) {
          if (
            hiddenIds.includes(conv.contactId) ||
            archivedIds.includes(conv.contactId)
          ) {
            continue;
          }
          if ((conv.unreadCount || 0) > 0) {
            unreadChats += 1;
          }
        }
        setTotalUnreadCount(unreadChats);
      }
    } catch {
      // Ignore transient network errors during background tab badge sync
    }
  }, [archivedIds, hiddenIds, setTotalUnreadCount, token]);

  useEffect(() => {
    syncUnreadChatCount();
  }, [syncUnreadChatCount]);

  useEffect(() => {
    if (!token) return;
    const unsubscribeConnect = onSocketConnect(() => {
      syncUnreadChatCount();
    });
    const unsubscribeReceive = onReceiveMessage((message) => {
      if (currentUserId && message.senderId === currentUserId) return;
      if (message.senderId) {
        restoreHiddenChat(message.senderId);
      }
      syncUnreadChatCount();
    });
    return () => {
      unsubscribeConnect();
      unsubscribeReceive();
    };
  }, [currentUserId, restoreHiddenChat, syncUnreadChatCount, token]);

  const activeIndex = useMemo(() => {
    const idx = AURORA_TABS.findIndex((t) =>
      t.href === '/'
        ? pathname === '/' || pathname === '/index'
        : pathname.startsWith(t.href),
    );
    return idx >= 0 ? idx : 0;
  }, [pathname]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg.primary }]}>
      <Tabs style={styles.tabs}>
        <TabSlot style={styles.slot} />
        <TabList asChild>
          <TabBar activeIndex={activeIndex}>
            {AURORA_TABS.map((tab) => (
              <TabTrigger
                key={tab.name}
                name={tab.name}
                href={tab.href as any}
                asChild
              >
                <TabBarButton routeName={tab.name} label={tab.label} />
              </TabTrigger>
            ))}
          </TabBar>
        </TabList>
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  tabs: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
});
