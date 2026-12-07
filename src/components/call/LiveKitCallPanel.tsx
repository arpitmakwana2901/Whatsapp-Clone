// src/components/call/LiveKitCallPanel.tsx
// Renders the active LiveKit WebRTC room with remote/local video tracks and audio routing.

import React, { useEffect, useMemo, useState } from 'react';
import { PermissionsAndroid, Platform, StyleSheet, Text, View } from 'react-native';
import { LocalVideoTrack, Track } from 'livekit-client';
import { CallControlsBar } from '@/components/call/CallControlsBar';
import { Avatar } from '@/components/ui/Avatar';
import { CallPeerSummary, CallType } from '@/services/callService';
import {
  getLiveKitModule,
  LiveKitReactNativeModule,
} from '@/services/livekitRuntime';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

interface LiveKitCallPanelProps {
  serverUrl: string;
  token: string;
  callType: CallType;
  statusLabel: string;
  peer: CallPeerSummary;
  bottomInset: number;
  topInset: number;
  onEndCall: () => void;
}

interface RoomStageProps {
  lk: LiveKitReactNativeModule;
  callType: CallType;
  statusLabel: string;
  peer: CallPeerSummary;
  bottomInset: number;
  topInset: number;
  onEndCall: () => void;
}

const LiveKitRoomStage: React.FC<RoomStageProps> = ({
  lk,
  callType,
  statusLabel,
  peer,
  bottomInset,
  topInset,
  onEndCall,
}) => {
  const { spacing, typography } = useAuroraTheme();
  const {
    VideoTrack,
    AudioSession,
    AndroidAudioTypePresets,
    useTracks,
    useLocalParticipant,
    isTrackReference,
  } = lk;

  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } =
    useLocalParticipant();
  const tracks = useTracks([Track.Source.Camera]);

  const [isSpeakerOn, setIsSpeakerOn] = useState(callType === 'video');
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [audioSessionReady, setAudioSessionReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    const startAudio = async () => {
      try {
        await AudioSession.configureAudio({
          android: {
            preferredOutputList:
              callType === 'video'
                ? ['bluetooth', 'headset', 'speaker', 'earpiece']
                : ['bluetooth', 'headset', 'earpiece', 'speaker'],
            audioTypeOptions: AndroidAudioTypePresets.communication,
          },
          ios: {
            defaultOutput: callType === 'video' ? 'speaker' : 'earpiece',
          },
        });
        await AudioSession.startAudioSession();
        if (mounted) {
          setAudioSessionReady(true);
        }
      } catch (err) {
        console.warn('[LIVEKIT] AudioSession setup error:', err);
      }
    };

    startAudio();
    return () => {
      mounted = false;
      setAudioSessionReady(false);
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, [AudioSession, AndroidAudioTypePresets, callType]);

  useEffect(() => {
    if (!audioSessionReady) return;
    const outputId =
      Platform.OS === 'ios'
        ? isSpeakerOn
          ? 'force_speaker'
          : 'default'
        : isSpeakerOn
        ? 'speaker'
        : 'earpiece';
    AudioSession.selectAudioOutput(outputId).catch((err) => {
      console.warn('[LIVEKIT] selectAudioOutput error:', err);
    });
  }, [AudioSession, audioSessionReady, isSpeakerOn]);

  const localVideoTrackRef = useMemo(
    () =>
      tracks.find(
        (t) =>
          isTrackReference(t) &&
          t.participant.isLocal &&
          t.publication.isSubscribed !== false &&
          !t.publication.isMuted,
      ),
    [isTrackReference, tracks],
  );

  const remoteVideoTrackRef = useMemo(
    () =>
      tracks.find(
        (t) =>
          isTrackReference(t) &&
          !t.participant.isLocal &&
          !t.publication.isMuted,
      ),
    [isTrackReference, tracks],
  );

  const handleToggleMute = async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    } catch (err) {
      console.warn('[LIVEKIT] Toggle mic error:', err);
    }
  };

  const handleToggleCamera = async () => {
    try {
      await localParticipant.setCameraEnabled(!isCameraEnabled);
    } catch (err) {
      console.warn('[LIVEKIT] Toggle camera error:', err);
    }
  };

  const handleFlipCamera = async () => {
    try {
      const pub = localParticipant.getTrackPublication(Track.Source.Camera);
      const track = pub?.track;
      if (track && track instanceof LocalVideoTrack) {
        const nextIsFront = !isFrontCamera;
        await track.restartTrack({
          facingMode: nextIsFront ? 'user' : 'environment',
        });
        setIsFrontCamera(nextIsFront);
      }
    } catch (err) {
      console.warn('[LIVEKIT] Flip camera error:', err);
    }
  };

  return (
    <View style={styles.stageContainer}>
      {remoteVideoTrackRef && isTrackReference(remoteVideoTrackRef) ? (
        <VideoTrack
          trackRef={remoteVideoTrackRef}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          zOrder={0}
        />
      ) : (
        <View style={styles.voiceCenter}>
          <Avatar
            name={peer.fullName}
            avatarUrl={peer.avatarUrl}
            size={116}
            hasUnreadRing
          />
          <Text
            style={[
              typography.h1,
              { color: '#FFFFFF', marginTop: spacing.lg },
            ]}
          >
            {peer.fullName}
          </Text>
          <Text
            style={[
              typography.body,
              { color: 'rgba(255,255,255,0.78)', marginTop: spacing.xs },
            ]}
          >
            {statusLabel}
          </Text>
        </View>
      )}

      {remoteVideoTrackRef ? (
        <View style={[styles.topOverlay, { top: topInset + spacing.md }]}>
          <Text style={[typography.h2, { color: '#FFFFFF' }]}>
            {peer.fullName}
          </Text>
          <Text
            style={[
              typography.caption,
              { color: 'rgba(255,255,255,0.85)', marginTop: 2 },
            ]}
          >
            {statusLabel}
          </Text>
        </View>
      ) : null}

      {isCameraEnabled &&
      localVideoTrackRef &&
      isTrackReference(localVideoTrackRef) ? (
        <View
          style={[
            styles.pipCard,
            { top: topInset + spacing.md, right: spacing.lg },
          ]}
        >
          <VideoTrack
            trackRef={localVideoTrackRef}
            style={StyleSheet.absoluteFill}
            objectFit="cover"
            mirror={isFrontCamera}
            zOrder={1}
          />
        </View>
      ) : null}

      <View
        style={[
          styles.bottomBarWrap,
          {
            paddingHorizontal: spacing.lg,
            paddingBottom: Math.max(bottomInset, spacing.lg) + spacing.sm,
          },
        ]}
      >
        <CallControlsBar
          isMuted={!isMicrophoneEnabled}
          isSpeakerOn={isSpeakerOn}
          isCameraOn={isCameraEnabled}
          showCameraToggle
          showFlipCamera={isCameraEnabled}
          onToggleMute={handleToggleMute}
          onToggleSpeaker={() => setIsSpeakerOn((prev) => !prev)}
          onToggleCamera={handleToggleCamera}
          onFlipCamera={handleFlipCamera}
          onEndCall={onEndCall}
        />
      </View>
    </View>
  );
};

export const LiveKitCallPanel: React.FC<LiveKitCallPanelProps> = ({
  serverUrl,
  token,
  callType,
  statusLabel,
  peer,
  bottomInset,
  topInset,
  onEndCall,
}) => {
  const showToast = useToastStore((s) => s.showToast);
  const [permissionsReady, setPermissionsReady] = useState(Platform.OS !== 'android');

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;

    const requestMediaPermissions = async () => {
      try {
        const required =
          callType === 'video'
            ? [
                PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
                PermissionsAndroid.PERMISSIONS.CAMERA,
              ]
            : [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];

        const results = await PermissionsAndroid.requestMultiple(required);
        const micGranted =
          results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] ===
          PermissionsAndroid.RESULTS.GRANTED;

        if (!micGranted && active) {
          showToast({
            title: 'Microphone Permission Required',
            subtitle: 'Allow Microphone access in Android Settings so your voice can be heard.',
            variant: 'error',
          });
        }
      } catch (err) {
        console.warn('[LIVEKIT] Android permission request failed:', err);
      } finally {
        if (active) {
          setPermissionsReady(true);
        }
      }
    };

    requestMediaPermissions();
    return () => {
      active = false;
    };
  }, [callType, showToast]);

  const lk = getLiveKitModule();
  if (!lk) return null;

  const { LiveKitRoom } = lk;

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect={permissionsReady}
      audio={true}
      video={callType === 'video'}
      onConnected={() => {
        logUserActivity('CALL', 'LiveKitRoom connected', { serverUrl, callType });
      }}
      onError={(err) => {
        const msg = err?.message || String(err);
        logUserActivity('ERROR', `LiveKitRoom error: ${msg}`);
        showToast({
          title: 'Call Audio Connection Issue',
          subtitle: msg,
          variant: 'error',
        });
      }}
      onMediaDeviceFailure={(failure) => {
        logUserActivity('ERROR', 'LiveKit media device failure', { failure: String(failure) });
        showToast({
          title: 'Microphone Access Error',
          subtitle: 'Check microphone permission and rebuild the Android dev client.',
          variant: 'error',
        });
      }}
      onDisconnected={() => {
        logUserActivity('CALL', 'LiveKitRoom disconnected');
        onEndCall();
      }}
    >
      <LiveKitRoomStage
        lk={lk}
        callType={callType}
        statusLabel={statusLabel}
        peer={peer}
        bottomInset={bottomInset}
        topInset={topInset}
        onEndCall={onEndCall}
      />
    </LiveKitRoom>
  );
};

const styles = StyleSheet.create({
  stageContainer: {
    flex: 1,
    backgroundColor: '#090D16',
  },
  voiceCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  topOverlay: {
    position: 'absolute',
    left: 20,
    right: 136,
    backgroundColor: 'rgba(9, 13, 22, 0.48)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
  },
  pipCard: {
    position: 'absolute',
    width: 108,
    height: 152,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    backgroundColor: '#111827',
  },
  bottomBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
