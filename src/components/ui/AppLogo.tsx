import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { useAuroraTheme } from '@/theme';

interface AppLogoProps {
  size?: number;
  borderRadius?: number;
  showBorder?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Reusable TAVRA brand logo badge backed by `assets/app_icon.png`.
 */
export const AppLogo: React.FC<AppLogoProps> = ({
  size = 36,
  borderRadius,
  showBorder = true,
  style,
}) => {
  const { colors } = useAuroraTheme();
  const resolvedRadius = borderRadius ?? Math.round(size * 0.28);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: resolvedRadius,
          backgroundColor: '#FFFFFF',
          borderWidth: showBorder ? StyleSheet.hairlineWidth : 0,
          borderColor: colors.border.subtle,
        },
        style,
      ]}
    >
      <Image
        source={require('@/assets/app_icon.png')}
        style={styles.image}
        contentFit="cover"
        accessibilityLabel="TAVRA app logo"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
