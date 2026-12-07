import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuroraTheme } from '@/theme';

interface AuroraBackgroundProps {
  subtle?: boolean;
}

/**
 * Ambient low-opacity mesh glow for depth without visual clutter.
 */
export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({
  subtle = false,
}) => {
  const { colors, isDark } = useAuroraTheme();
  const topOpacity = subtle ? (isDark ? 0.08 : 0.065) : isDark ? 0.14 : 0.11;
  const midOpacity = subtle ? (isDark ? 0.04 : 0.03) : isDark ? 0.07 : 0.05;
  const bottomOpacity = subtle ? (isDark ? 0.06 : 0.045) : isDark ? 0.1 : 0.075;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View
        style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg.primary }]}
      />
      <LinearGradient
        colors={[
          `rgba(108, 92, 231, ${topOpacity})`,
          'rgba(108, 92, 231, 0)',
        ]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 0.65 }}
        style={styles.topOrb}
      />
      <LinearGradient
        colors={[
          `rgba(59, 130, 246, ${midOpacity})`,
          'rgba(59, 130, 246, 0)',
        ]}
        start={{ x: 0.9, y: 0.15 }}
        end={{ x: 0.1, y: 0.8 }}
        style={styles.midOrb}
      />
      <LinearGradient
        colors={[
          'rgba(0, 217, 192, 0)',
          `rgba(0, 217, 192, ${bottomOpacity})`,
        ]}
        start={{ x: 0.2, y: 0.35 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.bottomOrb}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  topOrb: {
    position: 'absolute',
    top: -90,
    left: -60,
    right: -40,
    height: 340,
    borderRadius: 260,
  },
  midOrb: {
    position: 'absolute',
    top: '28%',
    right: -110,
    width: 280,
    height: 280,
    borderRadius: 140,
  },
  bottomOrb: {
    position: 'absolute',
    bottom: -100,
    left: -50,
    right: -50,
    height: 320,
    borderRadius: 260,
  },
});
