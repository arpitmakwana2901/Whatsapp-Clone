import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  GlassContainer,
  GlassView,
  isLiquidGlassAvailable,
} from 'expo-glass-effect';
import {
  CircleDashed,
  MessageCircle,
  Phone,
} from 'lucide-react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  SharedValue,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { TabListProps, TabTriggerSlotProps } from 'expo-router/ui';
import * as Haptics from 'expo-haptics';
import { Avatar } from '@/components/ui/Avatar';
import { useAuth } from '@/context/AuthContext';
import { useChatStore } from '@/store/useChatStore';
import { useUserStore } from '@/store/useUserStore';
import { useAuroraTheme } from '@/theme';

export interface AuroraTabRoute {
  name: string;
  label: string;
  href: string;
}

export const AURORA_TABS: readonly AuroraTabRoute[] = [
  { name: 'explore', label: 'Updates', href: '/explore' },
  { name: 'calls', label: 'Calls', href: '/calls' },
  { name: 'index', label: 'Chats', href: '/' },
  { name: 'settings', label: 'You', href: '/settings' },
];

const LIQUID_SPRING = {
  damping: 16,
  stiffness: 200,
  mass: 0.8,
};

interface LiquidTabContextValue {
  activeIndex: number;
  slotWidth: number;
  pillX: SharedValue<number>;
  scrubX: SharedValue<number>;
  scrubbing: SharedValue<boolean>;
}

const LiquidTabContext = createContext<LiquidTabContextValue | null>(null);

interface TabIconProps {
  name: string;
  focused: boolean;
}

const TabIcon: React.FC<TabIconProps> = ({ name, focused }) => {
  const { colors, isDark } = useAuroraTheme();
  const { user } = useAuth();
  const displayNameOverride = useUserStore((s) => s.displayNameOverride);
  const iconColor = isDark
    ? colors.icon.primary
    : focused
      ? colors.accent.primary
      : '#6D6D72';

  const profileName =
    user?.fullName || user?.name || displayNameOverride.trim() || 'You';
  const profileAvatarUrl = user?.avatarUrl || null;

  switch (name) {
    case 'explore':
      return (
        <CircleDashed
          size={20}
          color={iconColor}
          strokeWidth={focused ? 2.3 : 1.9}
        />
      );
    case 'index':
      return (
        <MessageCircle
          size={20}
          color={iconColor}
          strokeWidth={focused ? 2.3 : 1.9}
        />
      );
    case 'calls':
      return (
        <Phone
          size={20}
          color={iconColor}
          strokeWidth={focused ? 2.3 : 1.9}
        />
      );
    case 'settings':
      return (
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 12,
            borderWidth: focused ? 1.5 : 1,
            borderColor: focused
              ? iconColor
              : isDark
                ? 'rgba(255, 255, 255, 0.28)'
                : 'rgba(0, 0, 0, 0.16)',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          <Avatar
            name={profileName}
            avatarUrl={profileAvatarUrl}
            size={22}
          />
        </View>
      );
    default:
      return (
        <MessageCircle
          size={20}
          color={iconColor}
          strokeWidth={focused ? 2.3 : 1.9}
        />
      );
  }
};

interface TabBarButtonProps extends TabTriggerSlotProps {
  routeName: string;
  label: string;
}

export const TabBarButton = React.forwardRef<
  React.ComponentRef<typeof Pressable>,
  TabBarButtonProps
>(({ routeName, label, isFocused = false, onPress, ...rest }, ref) => {
  const { colors, isDark, radius, typography } = useAuroraTheme();
  const totalUnreadCount = useChatStore((s) => s.totalUnreadCount);
  const liquidCtx = useContext(LiquidTabContext);
  const tabIndex = AURORA_TABS.findIndex((t) => t.name === routeName);
  const fallbackX = useSharedValue(0);
  const fallbackBool = useSharedValue(false);

  const pillX = liquidCtx?.pillX ?? fallbackX;
  const scrubX = liquidCtx?.scrubX ?? fallbackX;
  const scrubbing = liquidCtx?.scrubbing ?? fallbackBool;
  const slotWidth = liquidCtx?.slotWidth ?? 0;

  const showUnreadBadge = routeName === 'index' && totalUnreadCount > 0;
  const activeTextColor = isDark ? colors.text.primary : colors.accent.primary;

  // Real-time lift & magnification as the liquid droplet glides over each tab
  const itemAnimatedStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0 || tabIndex < 0) {
      return {
        transform: [
          { translateY: withSpring(isFocused ? -1.5 : 0, LIQUID_SPRING) },
          { scale: withSpring(isFocused ? 1.06 : 1, LIQUID_SPRING) },
        ],
      };
    }

    const activePos = scrubbing.value ? scrubX.value : pillX.value;
    const currentTabFloat = activePos / slotWidth;
    const distance = Math.abs(currentTabFloat - tabIndex);
    const proximity = Math.max(0, 1 - distance);

    const targetLift = scrubbing.value
      ? -5 * proximity
      : isFocused
        ? -1.5
        : 0;
    const targetScale = scrubbing.value
      ? 1 + 0.2 * proximity
      : isFocused
        ? 1.07
        : 1;

    return {
      transform: [
        {
          translateY: scrubbing.value
            ? targetLift
            : withSpring(targetLift, LIQUID_SPRING),
        },
        {
          scale: scrubbing.value
            ? targetScale
            : withSpring(targetScale, LIQUID_SPRING),
        },
      ],
      opacity: scrubbing.value ? 0.65 + 0.35 * proximity : isFocused ? 1 : 0.8,
    };
  });

  return (
    <Pressable
      ref={ref}
      {...rest}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={styles.tabBtn}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
    >
      <Animated.View style={[styles.tabContentInner, itemAnimatedStyle]}>
        <View style={styles.iconHost}>
          <TabIcon name={routeName} focused={isFocused} />
          {showUnreadBadge ? (
            <View
              style={[
                styles.unreadBadge,
                {
                  backgroundColor: colors.accent.primary,
                  borderColor: colors.bg.secondary,
                  borderRadius: radius.full,
                },
              ]}
            >
              <Text
                style={[
                  typography.micro,
                  {
                    color: '#FFFFFF',
                    fontSize: 9,
                    lineHeight: 10,
                    fontWeight: '700',
                  },
                ]}
              >
                {totalUnreadCount > 99 ? '99+' : totalUnreadCount}
              </Text>
            </View>
          ) : null}
        </View>
        <Text
          style={[
            typography.micro,
            {
              color: isFocused ? activeTextColor : colors.text.secondary,
              fontSize: 11,
              lineHeight: 13,
              fontWeight: isFocused ? '700' : '500',
              marginTop: 2,
              textAlign: 'center',
            },
          ]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
});

TabBarButton.displayName = 'TabBarButton';

interface TabBarProps extends TabListProps {
  activeIndex: number;
}

/**
 * Apple iOS WhatsApp floating Liquid Glass tab bar (76% width)
 * with fluid droplet morphing, interactive scrubbing, and optical lift.
 */
export const TabBar: React.FC<TabBarProps> = ({
  activeIndex,
  children,
  ...rest
}) => {
  const router = useRouter();
  const { colors, isDark, radius, shadows } = useAuroraTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const pillX = useSharedValue(0);
  const dropletScaleX = useSharedValue(1);
  const dropletScaleY = useSharedValue(1);
  const scrubX = useSharedValue(0);
  const scrubbing = useSharedValue(false);
  const startDragX = useSharedValue(0);
  const prevIndexRef = useRef(-1);
  const lastHapticIdx = useSharedValue(activeIndex);

  const tabCount = AURORA_TABS.length;
  const innerPadding = 5;
  const slotWidth =
    barWidth > 0 ? (barWidth - innerPadding * 2) / tabCount : 0;

  let nativeLiquidGlass = false;
  try {
    nativeLiquidGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  } catch {
    nativeLiquidGlass = false;
  }

  const triggerStepHaptic = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
  }, []);

  const navigateToIndex = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(tabCount - 1, index));
      const target = AURORA_TABS[clamped];
      if (target && clamped !== activeIndex) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.replace(target.href as any);
      }
    },
    [activeIndex, router, tabCount],
  );

  // Interactive finger-scrubbing gesture across all tabs
  const panGesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-14, 14])
    .onStart(() => {
      if (slotWidth <= 0) return;
      const baseX = Math.max(0, activeIndex) * slotWidth;
      startDragX.value = baseX;
      scrubX.value = baseX;
      lastHapticIdx.value = activeIndex;
      scrubbing.value = true;
    })
    .onUpdate((event) => {
      if (slotWidth <= 0) return;
      const maxX = (tabCount - 1) * slotWidth;
      const nextX = Math.max(
        0,
        Math.min(maxX, startDragX.value + event.translationX),
      );
      scrubX.value = nextX;

      const hoverIdx = Math.max(
        0,
        Math.min(tabCount - 1, Math.round(nextX / slotWidth)),
      );
      if (hoverIdx !== lastHapticIdx.value) {
        lastHapticIdx.value = hoverIdx;
        runOnJS(triggerStepHaptic)();
      }
    })
    .onEnd((event) => {
      if (slotWidth <= 0) {
        scrubbing.value = false;
        return;
      }
      const projectedX = scrubX.value + event.velocityX * 0.04;
      const targetIdx = Math.max(
        0,
        Math.min(tabCount - 1, Math.round(projectedX / slotWidth)),
      );
      scrubbing.value = false;
      runOnJS(navigateToIndex)(targetIdx);
    })
    .onFinalize(() => {
      scrubbing.value = false;
    });

  // Trigger fluid droplet stretch & glide whenever activeIndex or layout changes
  useEffect(() => {
    if (slotWidth <= 0 || activeIndex < 0) return;

    const targetX = activeIndex * slotWidth;

    if (prevIndexRef.current === -1) {
      prevIndexRef.current = activeIndex;
      pillX.value = targetX;
      return;
    }

    const distanceTabs = Math.abs(activeIndex - prevIndexRef.current);
    prevIndexRef.current = activeIndex;

    if (distanceTabs > 0) {
      const peakStretchX = Math.min(1.26, 1.12 + distanceTabs * 0.05);
      dropletScaleX.value = withSequence(
        withTiming(peakStretchX, { duration: 105 }),
        withSpring(1, LIQUID_SPRING),
      );
      dropletScaleY.value = withSequence(
        withTiming(0.88, { duration: 105 }),
        withSpring(1, LIQUID_SPRING),
      );
    }

    pillX.value = withSpring(targetX, LIQUID_SPRING);
  }, [activeIndex, dropletScaleX, dropletScaleY, pillX, slotWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: scrubbing.value ? scrubX.value : pillX.value },
      { scaleX: scrubbing.value ? 1.12 : dropletScaleX.value },
      { scaleY: scrubbing.value ? 1.08 : dropletScaleY.value },
    ],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setBarWidth(w);
  };

  const dropletBorderColor = isDark
    ? 'rgba(255, 255, 255, 0.24)'
    : 'rgba(255, 255, 255, 0.94)';

  const outerGlassColors: readonly [string, string, string] = isDark
    ? [
        'rgba(255, 255, 255, 0.14)',
        'rgba(28, 28, 30, 0.92)',
        'rgba(14, 14, 16, 0.96)',
      ]
    : [
        'rgba(255, 255, 255, 0.96)',
        'rgba(246, 248, 247, 0.9)',
        'rgba(238, 242, 240, 0.92)',
      ];

  const dropletGradientColors: readonly [string, string] = isDark
    ? ['rgba(255, 255, 255, 0.22)', 'rgba(37, 211, 102, 0.2)']
    : ['rgba(255, 255, 255, 0.98)', 'rgba(29, 171, 97, 0.16)'];

  const renderPillContent = () => (
    <>
      {!nativeLiquidGlass ? (
        <LinearGradient
          colors={outerGlassColors}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.full }]}
          pointerEvents="none"
        />
      ) : null}

      {/* Liquid Glass Morphing Droplet Indicator */}
      {slotWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.dropletWrapper,
            {
              width: slotWidth,
              top: innerPadding,
              bottom: innerPadding,
              left: innerPadding,
              borderRadius: radius.full,
            },
            indicatorStyle,
          ]}
        >
          {nativeLiquidGlass ? (
            <GlassView
              glassEffectStyle="clear"
              isInteractive
              colorScheme={isDark ? 'dark' : 'light'}
              tintColor={
                isDark
                  ? 'rgba(37, 211, 102, 0.22)'
                  : 'rgba(29, 171, 97, 0.14)'
              }
              style={[
                styles.dropletSurface,
                {
                  borderRadius: radius.full,
                  borderColor: dropletBorderColor,
                },
              ]}
            />
          ) : (
            <LinearGradient
              colors={dropletGradientColors}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={[
                styles.dropletSurface,
                {
                  borderRadius: radius.full,
                  borderColor: dropletBorderColor,
                },
              ]}
            >
              <View
                style={[
                  styles.specularHighlight,
                  {
                    backgroundColor: isDark
                      ? 'rgba(255, 255, 255, 0.26)'
                      : 'rgba(255, 255, 255, 0.88)',
                    borderRadius: radius.full,
                  },
                ]}
              />
            </LinearGradient>
          )}
        </Animated.View>
      ) : null}

      <LiquidTabContext.Provider
        value={{
          activeIndex,
          slotWidth,
          pillX,
          scrubX,
          scrubbing,
        }}
      >
        <View style={styles.tabsRow}>{children}</View>
      </LiquidTabContext.Provider>
    </>
  );

  return (
    <View
      {...rest}
      pointerEvents="box-none"
      style={[
        styles.wrapper,
        {
          bottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <GestureDetector gesture={panGesture}>
        {nativeLiquidGlass ? (
          <GlassContainer spacing={10} style={styles.glassHost}>
            <GlassView
              onLayout={handleLayout}
              glassEffectStyle="regular"
              isInteractive
              colorScheme={isDark ? 'dark' : 'light'}
              style={[
                styles.pillContainerInner,
                shadows.soft,
                {
                  borderRadius: radius.full,
                  padding: innerPadding,
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.18)'
                    : 'rgba(255, 255, 255, 0.86)',
                },
              ]}
            >
              {renderPillContent()}
            </GlassView>
          </GlassContainer>
        ) : (
          <View
            onLayout={handleLayout}
            style={[
              styles.pillContainer,
              shadows.soft,
              Platform.OS === 'web'
                ? ({ backdropFilter: 'blur(24px)' } as Record<string, unknown>)
                : undefined,
              {
                backgroundColor: colors.bg.glassStrong,
                borderColor: isDark
                  ? 'rgba(255, 255, 255, 0.16)'
                  : 'rgba(29, 171, 97, 0.12)',
                borderRadius: radius.full,
                padding: innerPadding,
              },
            ]}
          >
            {renderPillContent()}
          </View>
        )}
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 40,
  },
  glassHost: {
    width: '76%',
    maxWidth: 340,
  },
  pillContainerInner: {
    width: '100%',
    borderWidth: 1,
    position: 'relative',
    overflow: 'visible',
  },
  pillContainer: {
    width: '76%',
    maxWidth: 340,
    borderWidth: 1,
    position: 'relative',
    overflow: 'visible',
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'visible',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    overflow: 'visible',
  },
  tabContentInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconHost: {
    position: 'relative',
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: -3,
    right: -10,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 3,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropletWrapper: {
    position: 'absolute',
    overflow: 'hidden',
  },
  dropletSurface: {
    flex: 1,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
  },
  specularHighlight: {
    width: '62%',
    height: 2,
    marginTop: 2,
    opacity: 0.9,
  },
});
