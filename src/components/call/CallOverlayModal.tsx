// src/components/call/CallOverlayModal.tsx
// Full-screen WhatsApp-style Voice & Video Call overlay modal (incoming, ringing, ongoing).

import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Phone, PhoneOff, Video } from 'lucide-react-native';

import { CallControlsBar } from '@/components/call/CallControlsBar';
import { LiveKitCallPanel } from '@/components/call/LiveKitCallPanel';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { getLiveKitRuntimeDiagnostics } from '@/services/livekitRuntime';
import { ActiveCallSession, useCallStore } from '@/store/useCallStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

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
  const { platform, isExpoGo, hasWebRTCModule, hasLiveKitModule, nativeAvailable } =
    getLiveKitRuntimeDiagnostics();
  const isOngoing = activeCall?.status === 'ongoing';
  const hasLiveKitRoom = Boolean(
    isOngoing &&
      activeCall?.livekit?.configured !== false &&
      activeCall?.livekit?.url &&
      activeCall?.livekit?.token &&
      nativeAvailable,
  );

  const fallbackNote =
    isOngoing && !hasLiveKitRoom
      ? !nativeAvailable
        ? platform === 'web' || isExpoGo
          ? 'Media stream requires a TAVRA Development Build (not Expo Go/Web).'
          : 'LiveKit WebRTC native module is missing in this build. Rebuild and install the TAVRA app.'
        : activeCall?.livekit?.configured === false
        ? 'Add LIVEKIT_URL, LIVEKIT_API_KEY & LIVEKIT_API_SECRET in backend/.env for audio/video media.'
        : 'Connecting media room...'
      : null;

  useEffect(() => {
    if (!activeCall) {
      logUserActivity('CALL', 'CallOverlayModal closed (activeCall=null)');
      return;
    }
    logUserActivity('CALL', 'CallOverlayModal state', {
      callId: activeCall.callId,
      roomName: activeCall.roomName,
      direction: activeCall.direction,
      status: activeCall.status,
      callType: activeCall.callType,
      hasLiveKitRoom,
      fallbackNote,
      livekitConfigured: Boolean(activeCall.livekit?.configured),
      livekitUrl: activeCall.livekit?.url || null,
      hasLivekitUrl: Boolean(activeCall.livekit?.url),
      hasLivekitToken: Boolean(activeCall.livekit?.token),
      tokenLength: activeCall.livekit?.token?.length || 0,
      platform,
      isExpoGo,
      hasWebRTCModule,
      hasLiveKitModule,
      nativeAvailable,
    });
  }, [
    activeCall,
    hasLiveKitRoom,
    fallbackNote,
    platform,
    isExpoGo,
    hasWebRTCModule,
    hasLiveKitModule,
    nativeAvailable,
  ]);

  if (!activeCall) {
    return null;
  }

  const isIncomingRinging =
    activeCall.direction === 'incoming' && activeCall.status === 'ringing';
  const callLabel = activeCall.callType === 'video' ? 'Video Call' : 'Voice Call';

  const fallbackMuted = mutedForCallId === (activeCall.callId || 'pending');
  const fallbackSpeaker =
    speakerForCallId?.callId === (activeCall.callId || 'pending')
      ? speakerForCallId.enabled
      : activeCall.callType === 'video';

  return (
    <Modal
      visible={Boolean(activeCall)}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        logUserActivity('CALL', 'CallOverlayModal hardware back/close requested', {
          callId: activeCall.callId,
          isIncomingRinging,
        });
        if (isIncomingRinging) {
          rejectIncomingCall();
        } else {
          endActiveCall();
        }
      }}
    >
      <SafeAreaView
        style={[
          styles.safeArea,
          { backgroundColor: hasLiveKitRoom ? '#0B141A' : colors.bg.primary },
        ]}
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
                  backgroundColor: colors.bg.tertiary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.full,
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 2,
                  marginTop: spacing.lg,
                  gap: spacing.xs,
                },
              ]}
            >
              <Text style={[typography.micro, { color: colors.text.secondary }]}>
                TAVRA {callLabel}
              </Text>
            </View>

            <View style={styles.centerContent}>
              <View
                style={[
                  styles.avatarRingOuter,
                  { backgroundColor: colors.accent.brightSoft },
                ]}
              >
                <Avatar
                  name={activeCall.peer.fullName}
                  avatarUrl={activeCall.peer.avatarUrl}
                  size={122}
                  ringColor={colors.accent.bright}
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
                    <View
                      style={[
                        styles.incomingCircle,
                        { backgroundColor: colors.status.error },
                      ]}
                    >
                      <PhoneOff size={28} color="#FFFFFF" />
                    </View>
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
                    <View
                      style={[
                        styles.incomingCircle,
                        { backgroundColor: colors.accent.bright },
                      ]}
                    >
                      {activeCall.callType === 'video' ? (
                        <Video size={28} color="#FFFFFF" />
                      ) : (
                        <Phone size={28} color="#FFFFFF" />
                      )}
                    </View>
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
                    const nextMuted = mutedForCallId !== key;
                    logUserActivity('CALL', 'Fallback overlay toggled mute', {
                      callId: activeCall.callId,
                      nextMuted,
                    });
                    setMutedForCallId((prev) => (prev === key ? null : key));
                  }}
                  onToggleSpeaker={() => {
                    const key = activeCall.callId || 'pending';
                    const nextSpeaker = !fallbackSpeaker;
                    logUserActivity('CALL', 'Fallback overlay toggled speaker', {
                      callId: activeCall.callId,
                      nextSpeaker,
                    });
                    setSpeakerForCallId({
                      callId: key,
                      enabled: nextSpeaker,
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
    borderWidth: StyleSheet.hairlineWidth,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  avatarRingOuter: {
    padding: 8,
    borderRadius: 999,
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
