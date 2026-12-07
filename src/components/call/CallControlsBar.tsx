// src/components/call/CallControlsBar.tsx
// Shared glassmorphic call control bar for voice and video calls.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Mic,
  MicOff,
  PhoneOff,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { useAuroraTheme } from '@/theme';

interface CallControlsBarProps {
  isMuted: boolean;
  isSpeakerOn: boolean;
  isCameraOn: boolean;
  showCameraToggle?: boolean;
  showFlipCamera?: boolean;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  onToggleCamera?: () => void;
  onFlipCamera?: () => void;
  onEndCall: () => void;
}

interface ControlButtonProps {
  label: string;
  active?: boolean;
  onPress: () => void;
  icon: React.ReactNode;
}

const ControlButton: React.FC<ControlButtonProps> = ({
  label,
  active = false,
  onPress,
  icon,
}) => {
  const { colors, typography } = useAuroraTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.controlItem,
        { opacity: pressed ? 0.78 : 1 },
      ]}
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.circleBtn,
          {
            backgroundColor: active
              ? 'rgba(255, 255, 255, 0.92)'
              : 'rgba(255, 255, 255, 0.16)',
            borderColor: 'rgba(255, 255, 255, 0.22)',
          },
        ]}
      >
        {icon}
      </View>
      <Text style={[typography.micro, { color: colors.text.onAccent }]}>
        {label}
      </Text>
    </Pressable>
  );
};

export const CallControlsBar: React.FC<CallControlsBarProps> = ({
  isMuted,
  isSpeakerOn,
  isCameraOn,
  showCameraToggle = true,
  showFlipCamera = false,
  onToggleMute,
  onToggleSpeaker,
  onToggleCamera,
  onFlipCamera,
  onEndCall,
}) => {
  const { radius, spacing, typography } = useAuroraTheme();

  return (
    <View
      style={[
        styles.bar,
        {
          borderRadius: radius.xl,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.md,
          gap: spacing.md,
        },
      ]}
    >
      <ControlButton
        label={isMuted ? 'Unmute' : 'Mute'}
        active={isMuted}
        onPress={onToggleMute}
        icon={
          isMuted ? (
            <MicOff size={22} color="#111827" />
          ) : (
            <Mic size={22} color="#FFFFFF" />
          )
        }
      />

      <ControlButton
        label={isSpeakerOn ? 'Speaker' : 'Earpiece'}
        active={isSpeakerOn}
        onPress={onToggleSpeaker}
        icon={
          isSpeakerOn ? (
            <Volume2 size={22} color="#111827" />
          ) : (
            <VolumeX size={22} color="#FFFFFF" />
          )
        }
      />

      {showCameraToggle && onToggleCamera ? (
        <ControlButton
          label={isCameraOn ? 'Cam On' : 'Cam Off'}
          active={isCameraOn}
          onPress={onToggleCamera}
          icon={
            isCameraOn ? (
              <Video size={22} color="#111827" />
            ) : (
              <VideoOff size={22} color="#FFFFFF" />
            )
          }
        />
      ) : null}

      {showFlipCamera && onFlipCamera ? (
        <ControlButton
          label="Flip"
          onPress={onFlipCamera}
          icon={<SwitchCamera size={22} color="#FFFFFF" />}
        />
      ) : null}

      <Pressable
        onPress={onEndCall}
        style={({ pressed }) => [
          styles.controlItem,
          { opacity: pressed ? 0.8 : 1 },
        ]}
        accessibilityLabel="End call"
      >
        <LinearGradient
          colors={['#FF5E7E', '#EF4444']}
          style={styles.endCircleBtn}
        >
          <PhoneOff size={22} color="#FFFFFF" />
        </LinearGradient>
        <Text style={[typography.micro, { color: '#FFFFFF' }]}>End</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  controlItem: {
    alignItems: 'center',
    gap: 6,
    minWidth: 54,
  },
  circleBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  endCircleBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
