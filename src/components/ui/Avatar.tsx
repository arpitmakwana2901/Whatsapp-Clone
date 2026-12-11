import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuroraTheme } from '@/theme';
import { resolveMediaUrl } from '@/services/messageService';
import { getInitials } from '@/utils/formatters';

interface AvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  size?: number;
  isOnline?: boolean;
  hasUnreadRing?: boolean;
  ringColor?: string;
  ringGradient?: readonly [string, string, ...string[]];
  ringWidth?: number;
  isGroup?: boolean;
  accentGradient?: readonly [string, string];
}

const AVATAR_TONES: readonly string[] = [
  '#075E54',
  '#128C7E',
  '#0F766E',
  '#1D6B5E',
  '#2D6A4F',
  '#335C67',
];

const pickTone = (name?: string | null): string => {
  if (!name) return AVATAR_TONES[0];
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) {
    sum += name.charCodeAt(i);
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length];
};

/**
 * Circular profile avatar with optional status/unread ring and online indicator dot.
 */
export const Avatar: React.FC<AvatarProps> = ({
  name,
  avatarUrl,
  size = 52,
  isOnline = false,
  hasUnreadRing = false,
  ringColor,
  ringGradient,
  ringWidth,
  accentGradient,
}) => {
  const { colors, typography } = useAuroraTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const [prevAvatar, setPrevAvatar] = useState<string | null>(null);
  const resolvedAvatar = resolveMediaUrl(avatarUrl);
  if (resolvedAvatar !== prevAvatar) {
    setPrevAvatar(resolvedAvatar);
    if (failedUri !== null) {
      setFailedUri(null);
    }
  }
  const showImage = Boolean(resolvedAvatar && failedUri !== resolvedAvatar);

  const initials = getInitials(name);
  const showRing = hasUnreadRing || Boolean(ringColor) || Boolean(ringGradient);
  const activeRingColor = ringColor ?? colors.accent.bright;
  const ringStroke = ringWidth ?? 2.5;
  const ringPadding = showRing ? ringStroke : 0;
  const gapSize = showRing ? 2 : 0;
  const innerSize = size - (ringPadding + gapSize) * 2;
  const tone = accentGradient ? accentGradient[0] : pickTone(name);
  const dotSize = Math.max(10, Math.round(size * 0.24));

  const renderInnerContent = (
    tileSize: number,
    fontSize: number,
    lineHeight: number,
  ) => {
    const circleRadius = tileSize / 2;
    if (showImage && resolvedAvatar) {
      return (
        <Image
          source={{ uri: resolvedAvatar }}
          recyclingKey={
            resolvedAvatar.startsWith('data:') ? undefined : resolvedAvatar
          }
          style={{
            width: tileSize,
            height: tileSize,
            borderRadius: circleRadius,
            backgroundColor: colors.bg.tertiary,
          }}
          contentFit="cover"
          transition={150}
          onError={(e) => {
            console.warn(
              '[Avatar] Failed to load avatar image:',
              resolvedAvatar,
              e?.error,
            );
            setFailedUri(resolvedAvatar);
          }}
        />
      );
    }

    return (
      <View
        style={[
          styles.innerCircle,
          {
            width: tileSize,
            height: tileSize,
            borderRadius: circleRadius,
            backgroundColor: tone,
          },
        ]}
      >
        <Text
          style={[
            typography.bodySemiBold,
            {
              color: colors.text.onAccent,
              fontSize,
              lineHeight,
            },
          ]}
        >
          {initials}
        </Text>
      </View>
    );
  };

  return (
    <View style={{ width: size, height: size, position: 'relative' }}>
      {showRing && ringGradient ? (
        <LinearGradient
          colors={ringGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.ringOuter,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              padding: ringStroke,
            },
          ]}
        >
          <View
            style={[
              styles.ringOuter,
              {
                width: size - ringStroke * 2,
                height: size - ringStroke * 2,
                borderRadius: (size - ringStroke * 2) / 2,
                padding: gapSize,
                backgroundColor: colors.bg.secondary,
              },
            ]}
          >
            {renderInnerContent(
              innerSize,
              Math.round(size * 0.33),
              Math.round(size * 0.39),
            )}
          </View>
        </LinearGradient>
      ) : showRing ? (
        <View
          style={[
            styles.ringOuter,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderWidth: ringStroke,
              borderColor: activeRingColor,
              padding: gapSize,
              backgroundColor: colors.bg.secondary,
            },
          ]}
        >
          {renderInnerContent(
            innerSize,
            Math.round(size * 0.33),
            Math.round(size * 0.39),
          )}
        </View>
      ) : (
        renderInnerContent(
          size,
          Math.round(size * 0.36),
          Math.round(size * 0.42),
        )
      )}

      {isOnline ? (
        <View
          style={[
            styles.onlineDot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: colors.status.success,
              borderColor: colors.bg.secondary,
              borderWidth: 2,
            },
          ]}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  ringOuter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCircle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
});
