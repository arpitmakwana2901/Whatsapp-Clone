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
  MessageCircle,
  Settings,
  Sparkles,
  Users,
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
import { useAuroraTheme } from '@/theme';

export interface AuroraTabRoute {
  name: string;
  label: string;
  href: string;
}

export const AURORA_TABS: readonly AuroraTabRoute[] = [
  { name: 'explore', label: 'Status', href: '/explore' },
  { name: 'index', label: 'Chat', href: '/' },
  { name: 'contacts', label: 'Contact', href: '/contacts' },
  { name: 'settings', label: 'Setting', href: '/settings' },
];

const LIQUID_SPRING = {
  damping: 15,
  stiffness: 190,
  mass: 0.85,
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
  const { colors } = useAuroraTheme();
  const iconColor = focused ? colors.text.primary : colors.text.secondary;

  switch (name) {
    case 'explore':
      return <Sparkles size={20} color={iconColor} strokeWidth={focused ? 2.4 : 2} />;
    case 'index':
      return <MessageCircle size={20} color={iconColor} strokeWidth={focused ? 2.4 : 2} />;
    case 'contacts':
      return <Users size={20} color={iconColor} strokeWidth={focused ? 2.4 : 2} />;
    case 'settings':
      return <Settings size={20} color={iconColor} strokeWidth={focused ? 2.4 : 2} />;
    default:
      return <MessageCircle size={20} color={iconColor} strokeWidth={focused ? 2.4 : 2} />;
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
  const { colors, typography } = useAuroraTheme();
  const liquidCtx = useContext(LiquidTabContext);
  const tabIndex = AURORA_TABS.findIndex((t) => t.name === routeName);
  const fallbackX = useSharedValue(0);
  const fallbackBool = useSharedValue(false);

  const pillX = liquidCtx?.pillX ?? fallbackX;
  const scrubX = liquidCtx?.scrubX ?? fallbackX;
  const scrubbing = liquidCtx?.scrubbing ?? fallbackBool;
  const slotWidth = liquidCtx?.slotWidth ?? 0;

  // Apple-style real-time lift & magnification as the liquid droplet passes over each tab
  const itemAnimatedStyle = useAnimatedStyle(() => {
    if (slotWidth <= 0 || tabIndex < 0) {
      return {
        transform: [
          { translateY: withSpring(isFocused ? -2 : 0, LIQUID_SPRING) },
          { scale: withSpring(isFocused ? 1.08 : 1, LIQUID_SPRING) },
        ],
      };
    }

    const activePos = scrubbing.value ? scrubX.value : pillX.value;
    const currentTabFloat = activePos / slotWidth;
    const distance = Math.abs(currentTabFloat - tabIndex);
    const proximity = Math.max(0, 1 - distance);

    // Stronger lift + enlargement while dragging/scrubbing under the liquid lens
    const targetLift = scrubbing.value
      ? -6 * proximity
      : isFocused
      ? -2.5
      : 0;
    const targetScale = scrubbing.value
      ? 1 + 0.24 * proximity
      : isFocused
      ? 1.1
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
      opacity: scrubbing.value ? 0.65 + 0.35 * proximity : isFocused ? 1 : 0.78,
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
        <TabIcon name={routeName} focused={isFocused} />
        <Text
          style={[
            typography.micro,
            {
              color: isFocused ? colors.text.primary : colors.text.secondary,
              fontWeight: isFocused ? '700' : '500',
              marginTop: 2,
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
 * Apple iOS-inspired floating Liquid Glass tab bar with fluid droplet morphing,
 * interactive horizontal scrubbing, and per-tab optical lift + magnification.
 */
export const TabBar: React.FC<TabBarProps> = ({
  activeIndex,
  children,
  ...rest
}) => {
  const router = useRouter();
  const { colors, isDark, radius, shadows, spacing } = useAuroraTheme();
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);

  const pillX = useSharedValue(0);
  const dropletScaleX = useSharedValue(1);
  const dropletScaleY = useSharedValue(1);
  const scrubX = useSharedValue(0);
  const scrubbing = useSharedValue(false);
  const startDragX = useSharedValue(0);
  const prevIndexRef = useRef(activeIndex);
  const lastHapticIdx = useSharedValue(activeIndex);

  const tabCount = AURORA_TABS.length;
  const innerPadding = 6;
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

  // Trigger fluid droplet stretch & glide whenever activeIndex changes
  useEffect(() => {
    if (slotWidth <= 0 || activeIndex < 0) return;

    const targetX = activeIndex * slotWidth;
    const distanceTabs = Math.abs(activeIndex - prevIndexRef.current);
    prevIndexRef.current = activeIndex;

    if (distanceTabs > 0) {
      const peakStretchX = Math.min(1.28, 1.14 + distanceTabs * 0.05);
      dropletScaleX.value = withSequence(
        withTiming(peakStretchX, { duration: 110 }),
        withSpring(1, LIQUID_SPRING),
      );
      dropletScaleY.value = withSequence(
        withTiming(0.88, { duration: 110 }),
        withSpring(1, LIQUID_SPRING),
      );
    }

    pillX.value = withSpring(targetX, LIQUID_SPRING);
  }, [activeIndex, dropletScaleX, dropletScaleY, pillX, slotWidth]);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: scrubbing.value ? scrubX.value : pillX.value },
      { scaleX: scrubbing.value ? 1.14 : dropletScaleX.value },
      { scaleY: scrubbing.value ? 1.1 : dropletScaleY.value },
    ],
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setBarWidth(w);
  };

  const dropletBorderColor = isDark
    ? 'rgba(255, 255, 255, 0.26)'
    : 'rgba(255, 255, 255, 0.92)';

  const outerGlassColors: readonly [string, string, string] = isDark
    ? [
        'rgba(255, 255, 255, 0.14)',
        'rgba(22, 29, 48, 0.84)',
        'rgba(10, 14, 24, 0.92)',
      ]
    : [
        'rgba(255, 255, 255, 0.95)',
        'rgba(245, 248, 255, 0.86)',
        'rgba(235, 240, 252, 0.9)',
      ];

  const dropletGradientColors: readonly [string, string] = isDark
    ? ['rgba(255, 255, 255, 0.24)', 'rgba(108, 92, 231, 0.26)']
    : ['rgba(255, 255, 255, 0.98)', 'rgba(108, 92, 231, 0.14)'];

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
                  ? 'rgba(108, 92, 231, 0.26)'
                  : 'rgba(108, 92, 231, 0.14)'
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
          bottom: Math.max(insets.bottom, spacing.md),
          paddingHorizontal: spacing.lg,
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
                styles.pillContainer,
                shadows.soft,
                {
                  borderRadius: radius.full,
                  padding: innerPadding,
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.16)'
                    : 'rgba(255, 255, 255, 0.8)',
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
                  : 'rgba(15, 23, 42, 0.08)',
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
    width: '100%',
    maxWidth: 460,
  },
  pillContainer: {
    width: '100%',
    maxWidth: 460,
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
    paddingVertical: 10,
    overflow: 'visible',
  },
  tabContentInner: {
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
    marginTop: 3,
    opacity: 0.75,
  },
});
