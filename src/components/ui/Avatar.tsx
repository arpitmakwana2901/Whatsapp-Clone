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
  isGroup?: boolean;
  accentGradient?: readonly [string, string];
}

const AVATAR_TONES: readonly (readonly [string, string])[] = [
  ['#6C5CE7', '#4A3FD8'],
  ['#00A896', '#00D9C0'],
  ['#EC4899', '#8B5CF6'],
  ['#3B82F6', '#06B6D4'],
  ['#F59E0B', '#EF4444'],
];

const pickTone = (name?: string | null): readonly [string, string] => {
  if (!name) return AVATAR_TONES[0];
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) {
    sum += name.charCodeAt(i);
  }
  return AVATAR_TONES[sum % AVATAR_TONES.length];
};

/**
 * Distinctive rounded-square avatar (NOT circular) with optional unread gradient ring & online dot.
 */
export const Avatar: React.FC<AvatarProps> = ({
  name,
  avatarUrl,
  size = 56,
  isOnline = false,
  hasUnreadRing = false,
  accentGradient,
}) => {
  const { colors, shadows, typography } = useAuroraTheme();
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
  const outerRadius = Math.round(size * 0.3);
  const innerSize = hasUnreadRing ? size - 6 : size;
  const innerRadius = Math.round(innerSize * 0.28);
  const tone = accentGradient ?? pickTone(name);
  const dotSize = Math.max(10, Math.round(size * 0.23));

  const renderTileContent = (tileSize: number, tileRadius: number, fontSize: number, lineHeight: number) => {
    if (showImage && resolvedAvatar) {
      return (
        <Image
          source={{ uri: resolvedAvatar }}
          recyclingKey={resolvedAvatar.startsWith('data:') ? undefined : resolvedAvatar}
          style={{
            width: tileSize,
            height: tileSize,
            borderRadius: tileRadius,
            backgroundColor: colors.bg.tertiary,
            overflow: 'hidden',
          }}
          contentFit="cover"
          transition={150}
          onError={(e) => {
            console.warn('[Avatar] Failed to load avatar image:', resolvedAvatar, e?.error);
            setFailedUri(resolvedAvatar);
          }}
        />
      );
    }

    return (
      <LinearGradient
        colors={tone}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[
          styles.innerTile,
          {
            width: tileSize,
            height: tileSize,
            borderRadius: tileRadius,
            borderWidth: hasUnreadRing ? 0 : 1,
            borderColor: colors.border.subtle,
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
      </LinearGradient>
    );
  };

  return (
    <View style={{ width: size, height: size, position: 'relative' }}>
      {hasUnreadRing ? (
        <LinearGradient
          colors={colors.accent.ringGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[
            styles.ringOuter,
            {
              width: size,
              height: size,
              borderRadius: outerRadius,
            },
          ]}
        >
          <View
            style={[
              styles.ringGap,
              {
                width: size - 4,
                height: size - 4,
                borderRadius: outerRadius - 2,
                backgroundColor: colors.bg.primary,
              },
            ]}
          >
            {renderTileContent(
              innerSize - 2,
              innerRadius,
              Math.round(size * 0.34),
              Math.round(size * 0.4),
            )}
          </View>
        </LinearGradient>
      ) : (
        renderTileContent(
          size,
          outerRadius,
          Math.round(size * 0.35),
          Math.round(size * 0.42),
        )
      )}

      {isOnline ? (
        <View
          style={[
            styles.onlineDot,
            shadows.soft,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: colors.status.success,
              borderColor: colors.bg.primary,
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
  ringGap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerTile: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  onlineDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
  },
});
