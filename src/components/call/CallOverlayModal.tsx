// src/components/call/CallOverlayModal.tsx
// Full-screen WhatsApp-style Voice & Video Call overlay modal (incoming, ringing, ongoing).

import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Phone, PhoneOff, ShieldCheck, Video } from 'lucide-react-native';

import { CallControlsBar } from '@/components/call/CallControlsBar';
import { LiveKitCallPanel } from '@/components/call/LiveKitCallPanel';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { isLiveKitNativeAvailable } from '@/services/livekitRuntime';
import { ActiveCallSession, useCallStore } from '@/store/useCallStore';
import { useAuroraTheme } from '@/theme';

const formatElapsedDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
};

const useCallElapsedLabel = (activeCall: ActiveCallSession | null): string => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isOngoing = activeCall?.status === 'ongoing';
  const answeredAt = activeCall?.answeredAt || null;

  useEffect(() => {
    if (!isOngoing) return;
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, [isOngoing]);

  if (!activeCall) return '';
  if (activeCall.direction === 'incoming' && activeCall.status === 'ringing') {
    const label = activeCall.callType === 'video' ? 'Video Call' : 'Voice Call';
    return `Incoming ${label}...`;
  }
  if (!isOngoing) {
    return 'Ringing...';
  }

  const startMs = answeredAt ? new Date(answeredAt).getTime() : nowMs;
  const elapsedSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  return formatElapsedDuration(elapsedSec);
};

export const CallOverlayModal: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { colors, radius, spacing, typography } = useAuroraTheme();

  const activeCall = useCallStore((s) => s.activeCall);
  const acceptIncomingCall = useCallStore((s) => s.acceptIncomingCall);
  const rejectIncomingCall = useCallStore((s) => s.rejectIncomingCall);
  const endActiveCall = useCallStore((s) => s.endActiveCall);

  const [mutedForCallId, setMutedForCallId] = useState<string | null>(null);
  const [speakerForCallId, setSpeakerForCallId] = useState<{
    callId: string;
    enabled: boolean;
  } | null>(null);

  const statusText = useCallElapsedLabel(activeCall);

  if (!activeCall) {
    return null;
  }

  const isIncomingRinging =
    activeCall.direction === 'incoming' && activeCall.status === 'ringing';
  const isOngoing = activeCall.status === 'ongoing';
  const callLabel = activeCall.callType === 'video' ? 'Video Call' : 'Voice Call';

  const fallbackMuted = mutedForCallId === (activeCall.callId || 'pending');
  const fallbackSpeaker =
    speakerForCallId?.callId === (activeCall.callId || 'pending')
      ? speakerForCallId.enabled
      : activeCall.callType === 'video';

  const hasLiveKitRoom =
    isOngoing &&
    Boolean(
      activeCall.livekit?.configured &&
        activeCall.livekit?.url &&
        activeCall.livekit?.token &&
        isLiveKitNativeAvailable(),
    );

  const fallbackNote =
    isOngoing && !hasLiveKitRoom
      ? !isLiveKitNativeAvailable()
        ? 'Media stream requires a TAVRA Development Build (not Expo Go/Web).'
        : !activeCall.livekit?.configured
        ? 'Add LIVEKIT_URL, LIVEKIT_API_KEY & LIVEKIT_API_SECRET in backend/.env for audio/video media.'
        : 'Connecting media room...'
      : null;

  return (
    <Modal
      visible={Boolean(activeCall)}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (isIncomingRinging) {
          rejectIncomingCall();
        } else {
          endActiveCall();
        }
      }}
    >
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: '#0A0F1C' }]}
        edges={hasLiveKitRoom ? ['left', 'right'] : ['top', 'bottom', 'left', 'right']}
      >
        {hasLiveKitRoom && activeCall.livekit?.url && activeCall.livekit?.token ? (
          <LiveKitCallPanel
            serverUrl={activeCall.livekit.url}
            token={activeCall.livekit.token}
            callType={activeCall.callType}
            statusLabel={statusText}
            peer={activeCall.peer}
            topInset={insets.top}
            bottomInset={insets.bottom}
            onEndCall={endActiveCall}
          />
        ) : (
          <View style={styles.fallbackStage}>
            <AuroraBackground />

            <View
              style={[
                styles.encryptionBadge,
                {
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 2,
                  marginTop: spacing.lg,
                  gap: spacing.xs,
                },
              ]}
            >
              <ShieldCheck size={14} color={colors.accent.secondary} />
              <Text style={[typography.micro, { color: colors.text.secondary }]}>
                TAVRA {callLabel}
              </Text>
            </View>

            <View style={styles.centerContent}>
              <View style={styles.avatarRingOuter}>
                <Avatar
                  name={activeCall.peer.fullName}
                  avatarUrl={activeCall.peer.avatarUrl}
                  size={122}
                  hasUnreadRing
                />
              </View>

              <Text
                style={[
                  typography.display,
                  {
                    color: colors.text.primary,
                    marginTop: spacing.xl,
                    textAlign: 'center',
                  },
                ]}
              >
                {activeCall.peer.fullName}
              </Text>

              {activeCall.peer.mobileNumber ? (
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.muted, marginTop: spacing.xs },
                  ]}
                >
                  {activeCall.peer.mobileNumber}
                </Text>
              ) : null}

              <Text
                style={[
                  typography.bodySemiBold,
                  {
                    color: isOngoing ? colors.accent.secondary : colors.text.secondary,
                    marginTop: spacing.md,
                  },
                ]}
              >
                {statusText}
              </Text>

              {fallbackNote ? (
                <View
                  style={[
                    styles.infoPill,
                    {
                      backgroundColor: colors.bg.glassStrong,
                      borderColor: colors.border.subtle,
                      borderRadius: radius.lg,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                      marginTop: spacing.lg,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.text.secondary, textAlign: 'center' },
                    ]}
                  >
                    {fallbackNote}
                  </Text>
                </View>
              ) : null}
            </View>

            <View
              style={{
                paddingHorizontal: spacing.xl,
                paddingBottom: spacing.xl,
              }}
            >
              {isIncomingRinging ? (
                <View style={styles.incomingActionsRow}>
                  <Pressable
                    onPress={rejectIncomingCall}
                    style={({ pressed }) => [
                      styles.incomingActionBtn,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                    accessibilityLabel="Decline call"
                  >
                    <LinearGradient
                      colors={['#FF5E7E', '#EF4444']}
                      style={styles.incomingCircle}
                    >
                      <PhoneOff size={28} color="#FFFFFF" />
                    </LinearGradient>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.primary, fontWeight: '600' },
                      ]}
                    >
                      Decline
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={acceptIncomingCall}
                    style={({ pressed }) => [
                      styles.incomingActionBtn,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                    accessibilityLabel="Accept call"
                  >
                    <LinearGradient
                      colors={['#10B981', '#059669']}
                      style={styles.incomingCircle}
                    >
                      {activeCall.callType === 'video' ? (
                        <Video size={28} color="#FFFFFF" />
                      ) : (
                        <Phone size={28} color="#FFFFFF" />
                      )}
                    </LinearGradient>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.primary, fontWeight: '600' },
                      ]}
                    >
                      Accept
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <CallControlsBar
                  isMuted={fallbackMuted}
                  isSpeakerOn={fallbackSpeaker}
                  isCameraOn={activeCall.callType === 'video'}
                  showCameraToggle={false}
                  showFlipCamera={false}
                  onToggleMute={() => {
                    const key = activeCall.callId || 'pending';
                    setMutedForCallId((prev) => (prev === key ? null : key));
                  }}
                  onToggleSpeaker={() => {
                    const key = activeCall.callId || 'pending';
                    setSpeakerForCallId({
                      callId: key,
                      enabled: !fallbackSpeaker,
                    });
                  }}
                  onEndCall={endActiveCall}
                />
              )}
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  fallbackStage: {
    flex: 1,
    justifyContent: 'space-between',
  },
  encryptionBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  avatarRingOuter: {
    padding: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(108, 92, 231, 0.16)',
  },
  infoPill: {
    borderWidth: 1,
    maxWidth: 320,
  },
  incomingActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  incomingActionBtn: {
    alignItems: 'center',
    gap: 10,
  },
  incomingCircle: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
