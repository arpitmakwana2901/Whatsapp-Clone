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
  const topOpacity = subtle ? (isDark ? 0.1 : 0.06) : isDark ? 0.16 : 0.09;
  const bottomOpacity = subtle ? (isDark ? 0.07 : 0.04) : isDark ? 0.12 : 0.06;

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
        end={{ x: 0.85, y: 0.6 }}
        style={styles.topOrb}
      />
      <LinearGradient
        colors={[
          'rgba(0, 217, 192, 0)',
          `rgba(0, 217, 192, ${bottomOpacity})`,
        ]}
        start={{ x: 0.2, y: 0.4 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.bottomOrb}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  topOrb: {
    position: 'absolute',
    top: -80,
    left: -50,
    right: -50,
    height: 320,
    borderRadius: 240,
  },
  bottomOrb: {
    position: 'absolute',
    bottom: -90,
    left: -40,
    right: -40,
    height: 300,
    borderRadius: 240,
  },
});
