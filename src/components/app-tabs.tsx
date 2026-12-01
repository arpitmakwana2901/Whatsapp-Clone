import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import {
  AURORA_TABS,
  TabBar,
  TabBarButton,
} from '@/components/ui/TabBar';
import { useAuroraTheme } from '@/theme';

export default function AppTabs() {
  const pathname = usePathname();
  const { colors } = useAuroraTheme();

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
