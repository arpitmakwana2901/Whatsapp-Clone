import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  Keyframe,
} from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import classes from './animated-icon.module.css';

const logoEntrance = new Keyframe({
  0: {
    transform: [{ scale: 0.92 }],
    opacity: 0.88,
  },
  45: {
    transform: [{ scale: 1.05 }],
    easing: Easing.out(Easing.cubic),
  },
  100: {
    transform: [{ scale: 1.0 }],
    opacity: 1,
    easing: Easing.inOut(Easing.cubic),
  },
});

const haloGlow = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ scale: 0.85 }],
  },
  50: {
    opacity: 0.42,
    transform: [{ scale: 1.18 }],
    easing: Easing.inOut(Easing.quad),
  },
  100: {
    opacity: 0.25,
    transform: [{ scale: 1.0 }],
    easing: Easing.inOut(Easing.quad),
  },
});

const brandEntrance = new Keyframe({
  0: {
    opacity: 0,
    transform: [{ translateY: 16 }],
  },
  25: {
    opacity: 0,
    transform: [{ translateY: 16 }],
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
    transform: [{ translateY: 14 }],
  },
  45: {
    opacity: 0,
    transform: [{ translateY: 14 }],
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
    transform: [{ scale: 1.15 }],
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  },
});

interface AnimatedSplashOverlayProps {
  isLoading?: boolean;
}

export function AnimatedSplashOverlay({ isLoading: propIsLoading }: AnimatedSplashOverlayProps) {
  const colorScheme = useColorScheme();
  const isDark = colorScheme === 'dark';

  const auth = useAuth();
  const isAppLoading = propIsLoading ?? auth?.isLoading ?? false;

  const [visible, setVisible] = useState(true);
  const [minTimeElapsed, setMinTimeElapsed] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => {
      setMinTimeElapsed(true);
    }, 1200);

    const safetyTimer = setTimeout(() => {
      setIsDismissing(true);
    }, 3500);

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

  const bgColor = isDark ? '#111B21' : '#FFFFFF';
  const titleColor = isDark ? '#E9EDEF' : '#111B21';
  const subtitleColor = isDark ? '#8696A0' : '#667781';
  const brandGreen = isDark ? '#00A884' : '#008069';
  const glowColor = isDark
    ? 'rgba(0, 168, 132, 0.28)'
    : 'rgba(0, 128, 105, 0.14)';

  if (!visible) return null;

  const renderContent = (isExitPhase: boolean) => (
    <>
      <View style={styles.centerContainer}>
        {isExitPhase ? (
          <View style={[styles.glowHalo, { backgroundColor: glowColor, opacity: 0 }]} />
        ) : (
          <Animated.View
            entering={haloGlow.duration(1200)}
            style={[styles.glowHalo, { backgroundColor: glowColor }]}
          />
        )}

        {isExitPhase ? (
          <View style={styles.iconWrapper}>
            <Image
              style={styles.logoImage}
              source={require('@/assets/images/app_icon.png')}
              contentFit="contain"
              priority="high"
            />
          </View>
        ) : (
          <Animated.View
            entering={logoEntrance.duration(700)}
            style={styles.iconWrapper}
          >
            <Image
              style={styles.logoImage}
              source={require('@/assets/images/app_icon.png')}
              contentFit="contain"
              priority="high"
            />
          </Animated.View>
        )}

        {isExitPhase ? (
          <View style={[styles.brandContainer, { opacity: 0 }]}>
            <Text style={[styles.brandTitle, { color: titleColor }]}>TAVRA</Text>
            <Text style={[styles.brandSubtitle, { color: subtitleColor }]}>
              Simple • Secure • Reliable
            </Text>
          </View>
        ) : (
          <Animated.View
            entering={brandEntrance.duration(650)}
            style={styles.brandContainer}
          >
            <Text style={[styles.brandTitle, { color: titleColor }]}>TAVRA</Text>
            <Text style={[styles.brandSubtitle, { color: subtitleColor }]}>
              Simple • Secure • Reliable
            </Text>
          </Animated.View>
        )}
      </View>

      {isExitPhase ? (
        <View style={[styles.footerContainer, { opacity: 0 }]}>
          <Text style={[styles.fromText, { color: subtitleColor }]}>from</Text>
          <Text style={[styles.companyText, { color: brandGreen }]}>TAVRA</Text>
          <View style={styles.encryptionRow}>
            <Ionicons
              name="lock-closed"
              size={12}
              color={brandGreen}
              style={styles.lockIcon}
            />
            <Text style={[styles.encryptionText, { color: subtitleColor }]}>
              End-to-end encrypted
            </Text>
          </View>
        </View>
      ) : (
        <Animated.View
          entering={footerEntrance.duration(700)}
          style={styles.footerContainer}
        >
          <Text style={[styles.fromText, { color: subtitleColor }]}>from</Text>
          <Text style={[styles.companyText, { color: brandGreen }]}>TAVRA</Text>
          <View style={styles.encryptionRow}>
            <Ionicons
              name="lock-closed"
              size={12}
              color={brandGreen}
              style={styles.lockIcon}
            />
            <Text style={[styles.encryptionText, { color: subtitleColor }]}>
              End-to-end encrypted
            </Text>
          </View>
        </Animated.View>
      )}
    </>
  );

  return isDismissing ? (
    <Animated.View
      entering={splashExit.duration(420).withCallback((finished) => {
        'worklet';
        if (finished) {
          setVisible(false);
        }
      })}
      style={[styles.splashOverlay, { backgroundColor: bgColor }]}
      pointerEvents="none"
    >
      {renderContent(true)}
    </Animated.View>
  ) : (
    <View style={[styles.splashOverlay, { backgroundColor: bgColor }]}>
      {renderContent(false)}
    </View>
  );
}

// Retain AnimatedIcon for web backward compatibility
const DURATION = 300;

const keyframe = new Keyframe({
  0: {
    transform: [{ scale: 0 }],
  },
  60: {
    transform: [{ scale: 1.2 }],
    easing: Easing.elastic(1.2),
  },
  100: {
    transform: [{ scale: 1 }],
    easing: Easing.elastic(1.2),
  },
});

const logoKeyframe = new Keyframe({
  0: {
    opacity: 0,
  },
  60: {
    transform: [{ scale: 1.2 }],
    opacity: 0,
    easing: Easing.elastic(1.2),
  },
  100: {
    transform: [{ scale: 1 }],
    opacity: 1,
    easing: Easing.elastic(1.2),
  },
});

const glowKeyframe = new Keyframe({
  0: {
    transform: [{ rotateZ: '-180deg' }, { scale: 0.8 }],
    opacity: 0,
  },
  [DURATION / 1000]: {
    transform: [{ rotateZ: '0deg' }, { scale: 1 }],
    opacity: 1,
    easing: Easing.elastic(0.7),
  },
  100: {
    transform: [{ rotateZ: '7200deg' }],
  },
});

export function AnimatedIcon() {
  return (
    <View style={styles.iconContainer}>
      <Animated.View entering={glowKeyframe.duration(60 * 1000 * 4)} style={styles.glow}>
        <Image style={styles.glow} source={require('@/assets/images/logo-glow.png')} />
      </Animated.View>

      <Animated.View style={styles.background} entering={keyframe.duration(DURATION)}>
        <div className={classes.expoLogoBackground} />
      </Animated.View>

      <Animated.View style={styles.imageContainer} entering={logoKeyframe.duration(DURATION)}>
        <Image
          style={styles.image}
          source={require('@/assets/images/app_icon.png')}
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
  },
  centerContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowHalo: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  iconWrapper: {
    width: 100,
    height: 100,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 8px 18px rgba(0, 128, 105, 0.18)',
  } as any,
  logoImage: {
    width: 100,
    height: 100,
    borderRadius: 24,
  },
  brandContainer: {
    alignItems: 'center',
    marginTop: 24,
  },
  brandTitle: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: 3.5,
  },
  brandSubtitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.6,
    marginTop: 6,
    textTransform: 'uppercase',
  },
  footerContainer: {
    position: 'absolute',
    bottom: 40,
    alignItems: 'center',
  },
  fromText: {
    fontSize: 11,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  companyText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 2.2,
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
    letterSpacing: 0.4,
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
  },
  image: {
    position: 'absolute',
    width: 76,
    height: 71,
  },
  background: {
    width: 128,
    height: 128,
    position: 'absolute',
  },
});
