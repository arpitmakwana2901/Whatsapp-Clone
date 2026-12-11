import React, { useEffect, useState } from 'react';
import { Dimensions, Platform, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useAuth } from '@/context/AuthContext';
import { useThemeStore } from '@/store/useThemeStore';
import { DarkAuroraColors, LightAuroraColors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

const logoEntrance = new Keyframe({
  0: {
    transform: [{ scale: 0.92 }],
    opacity: 0.85,
  },
  100: {
    transform: [{ scale: 1 }],
    opacity: 1,
    easing: Easing.out(Easing.cubic),
  },
});

const brandEntrance = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateY: 12 }],
  },
  30: {
    opacity: 0,
    transform: [{ translateY: 12 }],
  },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
});

const footerEntrance = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateY: 10 }],
  },
  45: {
    opacity: 0,
    transform: [{ translateY: 10 }],
  },
  100: {
    opacity: 1,
    transform: [{ translateY: 0 }],
    easing: Easing.out(Easing.cubic),
  },
});

const splashExit = new Keyframe({
  0: {
    opacity: 1,
    transform: [{ scale: 1 }],
  },
  100: {
    opacity: 0,
    transform: [{ scale: 1.06 }],
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  },
});

interface AnimatedSplashOverlayProps {
  isLoading?: boolean;
}

export function AnimatedSplashOverlay({
  isLoading: propIsLoading,
}: AnimatedSplashOverlayProps) {
  const mode = useThemeStore((s) => s.mode);
  const isDark = mode === 'dark';
  const palette = isDark ? DarkAuroraColors : LightAuroraColors;

  const auth = useAuth();
  const isAppLoading = propIsLoading ?? auth?.isLoading ?? false;

  const [visible, setVisible] = useState(true);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, 1050);

    const safetyTimer = setTimeout(() => {
      setIsDismissing(true);
    }, 3200);

    return () => {
      clearTimeout(minTimer);
      clearTimeout(safetyTimer);
    };
  }, []);

  useEffect(() => {
    if (minTimeElapsed && !isAppLoading && !isDismissing) {
      const dismissTimer = setTimeout(() => {
        setIsDismissing(true);
      }, 50);
      return () => clearTimeout(dismissTimer);
    }
  }, [minTimeElapsed, isAppLoading, isDismissing]);

  if (!visible) return null;

  const renderContent = (isExitPhase: boolean) => (
    <>
      <View style={styles.centerContainer}>
        {isExitPhase ? (
          <View style={styles.iconWrapper}>
            <Image
              style={styles.logoImage}
              source={require('@/assets/app_icon.png')}
              contentFit="contain"
              priority="high"
            />
          </View>
        ) : (
          <Animated.View
            entering={logoEntrance.duration(560)}
            style={styles.iconWrapper}
          >
            <Image
              style={styles.logoImage}
              source={require('@/assets/app_icon.png')}
              contentFit="contain"
              priority="high"
            />
          </Animated.View>
        )}

        {isExitPhase ? (
          <View style={[styles.brandContainer, { opacity: 0 }]}>
            <Text style={[styles.brandTitle, { color: palette.text.primary }]}>
              TAVRA
            </Text>
            <Text
              style={[styles.brandSubtitle, { color: palette.text.secondary }]}
            >
              Simple • Secure • Reliable
            </Text>
          </View>
        ) : (
          <Animated.View
            entering={brandEntrance.duration(540)}
            style={styles.brandContainer}
          >
            <Text style={[styles.brandTitle, { color: palette.text.primary }]}>
              TAVRA
            </Text>
            <Text
              style={[styles.brandSubtitle, { color: palette.text.secondary }]}
            >
              Simple • Secure • Reliable
            </Text>
          </Animated.View>
        )}
      </View>

      {isExitPhase ? (
        <View style={[styles.footerContainer, { opacity: 0 }]}>
          <Text style={[styles.fromText, { color: palette.text.secondary }]}>
            from
          </Text>
          <Text style={[styles.companyText, { color: palette.accent.primary }]}>
            TAVRA
          </Text>
          <View style={styles.encryptionRow}>
            <Ionicons
              name="lock-closed"
              size={12}
              color={palette.accent.primary}
              style={styles.lockIcon}
            />
            <Text
              style={[styles.encryptionText, { color: palette.text.secondary }]}
            >
              End-to-end encrypted
            </Text>
          </View>
        </View>
      ) : (
        <Animated.View
          entering={footerEntrance.duration(580)}
          style={styles.footerContainer}
        >
          <Text style={[styles.fromText, { color: palette.text.secondary }]}>
            from
          </Text>
          <Text style={[styles.companyText, { color: palette.accent.primary }]}>
            TAVRA
          </Text>
          <View style={styles.encryptionRow}>
            <Ionicons
              name="lock-closed"
              size={12}
              color={palette.accent.primary}
              style={styles.lockIcon}
            />
            <Text
              style={[styles.encryptionText, { color: palette.text.secondary }]}
            >
              End-to-end encrypted
            </Text>
          </View>
        </Animated.View>
      )}
    </>
  );

  return isDismissing ? (
    <Animated.View
      entering={splashExit.duration(340).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      style={[styles.splashOverlay, { backgroundColor: palette.bg.primary }]}
      pointerEvents="none"
    >
      {renderContent(true)}
    </Animated.View>
  ) : (
    <View
      onLayout={() => {
        SplashScreen.hideAsync().catch(() => {});
      }}
      style={[styles.splashOverlay, { backgroundColor: palette.bg.primary }]}
    >
      {renderContent(false)}
    </View>
  );
}

const INITIAL_SCALE_FACTOR = Dimensions.get('screen').height / 90;
const DURATION = 600;

const keyframe = new Keyframe({
  0: {
    transform: [{ scale: INITIAL_SCALE_FACTOR }],
  },
  100: {
    transform: [{ scale: 1 }],
    easing: Easing.elastic(0.7),
  },
});

const logoKeyframe = new Keyframe({
  0: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
  },
  40: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
    easing: Easing.elastic(0.7),
  },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.elastic(0.7),
  },
});

const glowKeyframe = new Keyframe({
  0: {
    transform: [{ rotateZ: '0deg' }],
  },
  100: {
    transform: [{ rotateZ: '7200deg' }],
  },
});

export function AnimatedIcon() {
  return (
    <View style={styles.iconContainer}>
      <Animated.View
        entering={glowKeyframe.duration(60 * 1000 * 4)}
        style={styles.glow}
      >
        <Image
          style={styles.glow}
          source={require('@/assets/images/logo-glow.png')}
        />
      </Animated.View>

      <Animated.View
        entering={keyframe.duration(DURATION)}
        style={styles.background}
      />
      <Animated.View
        style={styles.imageContainer}
        entering={logoKeyframe.duration(DURATION)}
      >
        <Image
          style={styles.image}
          source={require('@/assets/app_icon.png')}
          contentFit="contain"
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99999,
    elevation: 99999,
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapper: {
    width: 92,
    height: 92,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#075E54',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 5,
  },
  logoImage: {
    width: 92,
    height: 92,
    borderRadius: 22,
  },
  brandContainer: {
    alignItems: 'center',
    marginTop: 20,
  },
  brandTitle: {
    fontSize: 25,
    fontWeight: '700',
    letterSpacing: 3,
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 1.2,
    marginTop: 6,
    textTransform: 'uppercase',
  },
  footerContainer: {
    position: 'absolute',
    bottom: Platform.OS === 'ios' ? 48 : 36,
    alignItems: 'center',
  },
  fromText: {
    fontSize: 11,
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  companyText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 8,
  },
  encryptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  lockIcon: {
    marginRight: 5,
  },
  encryptionText: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.3,
  },
  imageContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  glow: {
    width: 201,
    height: 201,
    position: 'absolute',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 128,
    height: 128,
    zIndex: 100,
  },
  image: {
    width: 100,
    height: 100,
    borderRadius: 20,
  },
  background: {
    borderRadius: 40,
    backgroundColor: '#075E54',
    width: 128,
    height: 128,
    position: 'absolute',
  },
});
