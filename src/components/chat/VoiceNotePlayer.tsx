import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  GestureResponderEvent,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Mic, Pause, Play } from 'lucide-react-native';
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import { useAuroraTheme } from '@/theme';

interface VoiceNotePlayerProps {
  audioUri: string | null;
  durationSec?: number | null;
  waveform?: number[];
  isMine: boolean;
  messageId: string;
  activeAudioId: string | null;
  onStartPlay: (id: string) => void;
  isUploading?: boolean;
}

const DEFAULT_BARS = [
  0.3, 0.55, 0.8, 0.45, 0.9, 0.65, 0.4, 0.75, 0.95, 0.6, 0.35, 0.7, 0.85,
  0.5, 0.4, 0.75, 0.9, 0.55, 0.35, 0.65, 0.8, 0.5, 0.4, 0.6, 0.45, 0.3,
];

const formatDuration = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

const normalizeWaveform = (raw?: number[], targetCount = 26): number[] => {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_BARS;
  }
  const result: number[] = [];
  for (let i = 0; i < targetCount; i += 1) {
    const idx = Math.floor((i / targetCount) * raw.length);
    const val = raw[Math.min(idx, raw.length - 1)] ?? 0.3;
    result.push(Math.max(0.18, Math.min(1, val)));
  }
  return result;
};

export const VoiceNotePlayer: React.FC<VoiceNotePlayerProps> = ({
  audioUri,
  durationSec,
  waveform,
  isMine,
  messageId,
  activeAudioId,
  onStartPlay,
  isUploading = false,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const player = useAudioPlayer(audioUri || null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [waveformWidth, setWaveformWidth] = useState(140);

  const bars = useMemo(() => normalizeWaveform(waveform), [waveform]);

  const totalDuration =
    status.duration && status.duration > 0
      ? status.duration
      : durationSec && durationSec > 0
      ? durationSec
      : 0;

  const progress =
    totalDuration > 0
      ? Math.max(0, Math.min(1, (status.currentTime || 0) / totalDuration))
      : 0;

  useEffect(() => {
    if (activeAudioId !== messageId && status.playing) {
      player.pause();
    }
  }, [activeAudioId, messageId, player, status.playing]);

  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [player, status.didJustFinish]);

  const handleTogglePlay = async () => {
    if (!audioUri || isUploading) return;

    if (status.playing) {
      player.pause();
      return;
    }

    try {
      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: false,
      });
    } catch {
      // Non-fatal on web/older devices
    }

    onStartPlay(messageId);

    if (totalDuration > 0 && status.currentTime >= totalDuration - 0.15) {
      await player.seekTo(0);
    }
    player.play();
  };

  const handleWaveformPress = async (e: GestureResponderEvent) => {
    if (!audioUri || isUploading || totalDuration <= 0 || waveformWidth <= 0) {
      return;
    }
    const x = Math.max(0, Math.min(waveformWidth, e.nativeEvent.locationX));
    const ratio = x / waveformWidth;
    await player.seekTo(ratio * totalDuration);
  };

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) setWaveformWidth(w);
  };

  const displaySeconds =
    status.playing ||
    (status.currentTime > 0 && status.currentTime < totalDuration)
      ? status.currentTime
      : totalDuration;

  const activeBarColor = isMine ? colors.text.onSent : colors.accent.secondary;
  const inactiveBarColor = isMine
    ? 'rgba(255, 255, 255, 0.34)'
    : colors.border.medium;
  const metaColor = isMine ? 'rgba(255, 255, 255, 0.8)' : colors.text.muted;

  return (
    <View style={styles.container}>
      <Pressable
        style={({ pressed }) => [
          styles.playBtn,
          {
            borderRadius: radius.full,
            backgroundColor: isMine
              ? 'rgba(255, 255, 255, 0.22)'
              : colors.accent.primary,
            marginRight: spacing.sm + 2,
          },
          pressed && styles.pressed,
        ]}
        onPress={handleTogglePlay}
        disabled={!audioUri || isUploading}
        accessibilityLabel={
          status.playing ? 'Pause voice note' : 'Play voice note'
        }
      >
        {isUploading ? (
          <ActivityIndicator
            size="small"
            color={isMine ? colors.text.onSent : colors.text.onAccent}
          />
        ) : status.playing ? (
          <Pause
            size={18}
            color={isMine ? colors.text.onSent : colors.text.onAccent}
            fill={isMine ? colors.text.onSent : colors.text.onAccent}
          />
        ) : (
          <Play
            size={18}
            color={isMine ? colors.text.onSent : colors.text.onAccent}
            fill={isMine ? colors.text.onSent : colors.text.onAccent}
            style={styles.playIconOffset}
          />
        )}
      </Pressable>

      <View style={styles.rightCol}>
        <Pressable
          style={styles.waveformContainer}
          onPress={handleWaveformPress}
          onLayout={handleLayout}
        >
          {bars.map((amp, idx) => {
            const barRatio = (idx + 0.5) / bars.length;
            const isPlayed = progress > 0 && barRatio <= progress;
            return (
              <View
                key={idx}
                style={[
                  styles.bar,
                  {
                    height: Math.max(4, Math.round(amp * 26)),
                    backgroundColor: isPlayed
                      ? activeBarColor
                      : inactiveBarColor,
                  },
                ]}
              />
            );
          })}
        </Pressable>

        <View style={[styles.durationRow, { gap: spacing.xs }]}>
          <Mic
            size={11}
            color={status.playing ? activeBarColor : metaColor}
          />
          <Text style={[typography.micro, { color: metaColor }]}>
            {formatDuration(displaySeconds)}
          </Text>
        </View>
      </View>
    </View>
  );
};

export default VoiceNotePlayer;

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 215,
    paddingVertical: 2,
  },
  playBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playIconOffset: {
    marginLeft: 2,
  },
  pressed: {
    opacity: 0.75,
  },
  rightCol: {
    flex: 1,
  },
  waveformContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 30,
    paddingVertical: 2,
  },
  bar: {
    width: 3,
    borderRadius: 2,
    marginHorizontal: 1,
  },
  durationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
});
