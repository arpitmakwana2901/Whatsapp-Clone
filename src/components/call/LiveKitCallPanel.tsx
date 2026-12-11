// src/components/call/LiveKitCallPanel.tsx
// Renders the active LiveKit WebRTC room with remote/local video tracks and audio routing.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, StyleSheet, Text, View } from 'react-native';
import {
  ConnectionState,
  LocalVideoTrack,
  RoomEvent,
  Track,
} from 'livekit-client';
import { CallControlsBar } from '@/components/call/CallControlsBar';
import { Avatar } from '@/components/ui/Avatar';
import { CallPeerSummary, CallType } from '@/services/callService';
import {
  ensureLiveKitGlobalsRegistered,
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
  audioSessionReady: boolean;
  connectionError: string | null;
  onEndCall: () => void;
}

const LiveKitRoomStage: React.FC<RoomStageProps> = ({
  lk,
  callType,
  statusLabel,
  peer,
  bottomInset,
  topInset,
  audioSessionReady,
  connectionError,
  onEndCall,
}) => {
  const { spacing, typography } = useAuroraTheme();
  const {
    VideoTrack,
    AudioSession,
    useRoomContext,
    useTracks,
    useLocalParticipant,
    useRemoteParticipants,
    useConnectionState,
    isTrackReference,
  } = lk;

  const room = useRoomContext();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled } =
    useLocalParticipant();
  const connectionState = useConnectionState();
  const remoteParticipants = useRemoteParticipants();
  const tracks = useTracks([Track.Source.Camera]);
  const audioTracks = useTracks([Track.Source.Microphone]);

  const [isSpeakerOn, setIsSpeakerOn] = useState(callType === 'video');
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const userToggledMuteRef = useRef(false);
  const syncedConnectedMicRef = useRef(false);

  useEffect(() => {
    logUserActivity('CALL', 'LiveKitRoomStage mounted', {
      callType,
      peerId: peer.id,
      peerName: peer.fullName,
    });
    return () => {
      logUserActivity('CALL', 'LiveKitRoomStage unmounted', {
        callType,
        peerId: peer.id,
      });
    };
  }, [callType, peer.id, peer.fullName]);

  useEffect(() => {
    if (!room) return;
    const handleSignalConnected = () => {
      logUserActivity('CALL', 'LiveKit RoomEvent.SignalConnected', {
        roomName: room.name,
        localIdentity: room.localParticipant.identity,
      });
    };
    const handleConnectionStateChanged = (state: ConnectionState) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.ConnectionStateChanged', {
        roomName: room.name,
        state,
        remoteParticipants: room.remoteParticipants.size,
      });
    };
    const handleReconnecting = () => {
      logUserActivity('CALL', 'LiveKit RoomEvent.Reconnecting', { roomName: room.name });
    };
    const handleReconnected = () => {
      logUserActivity('CALL', 'LiveKit RoomEvent.Reconnected', { roomName: room.name });
    };
    const handleDisconnectedEvent = (reason?: unknown) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.Disconnected', {
        roomName: room.name,
        reason: reason !== undefined ? String(reason) : 'unknown',
      });
    };
    const handleParticipantConnected = (participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.ParticipantConnected', {
        identity: participant?.identity,
        name: participant?.name,
        remoteCount: room.remoteParticipants.size,
      });
    };
    const handleParticipantDisconnected = (participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.ParticipantDisconnected', {
        identity: participant?.identity,
        remoteCount: room.remoteParticipants.size,
      });
    };
    const handleLocalTrackPublished = (publication: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.LocalTrackPublished', {
        source: publication?.source,
        kind: publication?.kind,
        trackSid: publication?.trackSid,
        isMuted: publication?.isMuted,
      });
    };
    const handleLocalTrackUnpublished = (publication: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.LocalTrackUnpublished', {
        source: publication?.source,
        kind: publication?.kind,
        trackSid: publication?.trackSid,
      });
    };
    const handleTrackSubscribed = (track: any, publication: any, participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.TrackSubscribed', {
        fromIdentity: participant?.identity,
        kind: track?.kind,
        source: publication?.source,
        trackSid: publication?.trackSid,
        isMuted: publication?.isMuted,
        isSubscribed: publication?.isSubscribed,
      });
    };
    const handleTrackUnsubscribed = (_track: any, publication: any, participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.TrackUnsubscribed', {
        fromIdentity: participant?.identity,
        source: publication?.source,
        trackSid: publication?.trackSid,
      });
    };
    const handleTrackMuted = (publication: any, participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.TrackMuted', {
        identity: participant?.identity,
        isLocal: Boolean(participant?.isLocal),
        kind: publication?.kind,
        source: publication?.source,
        trackSid: publication?.trackSid,
      });
    };
    const handleTrackUnmuted = (publication: any, participant: any) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.TrackUnmuted', {
        identity: participant?.identity,
        isLocal: Boolean(participant?.isLocal),
        kind: publication?.kind,
        source: publication?.source,
        trackSid: publication?.trackSid,
      });
    };
    const handleActiveSpeakersChanged = (speakers: any[]) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.ActiveSpeakersChanged', {
        count: Array.isArray(speakers) ? speakers.length : 0,
        identities: Array.isArray(speakers)
          ? speakers.map((s) => s?.identity).filter(Boolean)
          : [],
      });
    };
    const handleAudioPlaybackChanged = (canPlay: boolean) => {
      logUserActivity('CALL', 'LiveKit RoomEvent.AudioPlaybackStatusChanged', {
        canPlaybackAudio: canPlay,
      });
    };
    const handleTrackSubFailed = (
      trackSid: string,
      participant: any,
      reason?: unknown,
    ) => {
      logUserActivity('ERROR', 'LiveKit RoomEvent.TrackSubscriptionFailed', {
        fromIdentity: participant?.identity,
        trackSid,
        error:
          reason instanceof Error
            ? reason.message
            : reason !== undefined
            ? String(reason)
            : 'unknown',
      });
    };
    const handleMediaDevicesErrorEvent = (error: Error) => {
      logUserActivity('ERROR', 'LiveKit RoomEvent.MediaDevicesError', {
        error: error?.message || String(error),
      });
    };

    room
      .on(RoomEvent.SignalConnected, handleSignalConnected)
      .on(RoomEvent.ConnectionStateChanged, handleConnectionStateChanged)
      .on(RoomEvent.Reconnecting, handleReconnecting)
      .on(RoomEvent.Reconnected, handleReconnected)
      .on(RoomEvent.Disconnected, handleDisconnectedEvent)
      .on(RoomEvent.ParticipantConnected, handleParticipantConnected)
      .on(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected)
      .on(RoomEvent.LocalTrackPublished, handleLocalTrackPublished)
      .on(RoomEvent.LocalTrackUnpublished, handleLocalTrackUnpublished)
      .on(RoomEvent.TrackSubscribed, handleTrackSubscribed)
      .on(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed)
      .on(RoomEvent.TrackMuted, handleTrackMuted)
      .on(RoomEvent.TrackUnmuted, handleTrackUnmuted)
      .on(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakersChanged)
      .on(RoomEvent.AudioPlaybackStatusChanged, handleAudioPlaybackChanged)
      .on(RoomEvent.TrackSubscriptionFailed, handleTrackSubFailed)
      .on(RoomEvent.MediaDevicesError, handleMediaDevicesErrorEvent);

    return () => {
      room
        .off(RoomEvent.SignalConnected, handleSignalConnected)
        .off(RoomEvent.ConnectionStateChanged, handleConnectionStateChanged)
        .off(RoomEvent.Reconnecting, handleReconnecting)
        .off(RoomEvent.Reconnected, handleReconnected)
        .off(RoomEvent.Disconnected, handleDisconnectedEvent)
        .off(RoomEvent.ParticipantConnected, handleParticipantConnected)
        .off(RoomEvent.ParticipantDisconnected, handleParticipantDisconnected)
        .off(RoomEvent.LocalTrackPublished, handleLocalTrackPublished)
        .off(RoomEvent.LocalTrackUnpublished, handleLocalTrackUnpublished)
        .off(RoomEvent.TrackSubscribed, handleTrackSubscribed)
        .off(RoomEvent.TrackUnsubscribed, handleTrackUnsubscribed)
        .off(RoomEvent.TrackMuted, handleTrackMuted)
        .off(RoomEvent.TrackUnmuted, handleTrackUnmuted)
        .off(RoomEvent.ActiveSpeakersChanged, handleActiveSpeakersChanged)
        .off(RoomEvent.AudioPlaybackStatusChanged, handleAudioPlaybackChanged)
        .off(RoomEvent.TrackSubscriptionFailed, handleTrackSubFailed)
        .off(RoomEvent.MediaDevicesError, handleMediaDevicesErrorEvent);
    };
  }, [room]);

  useEffect(() => {
    logUserActivity('CALL', 'LiveKitRoomStage status', {
      connectionState,
      audioSessionReady,
      isMicrophoneEnabled,
      isCameraEnabled,
      remoteCount: remoteParticipants.length,
      remoteIdentities: remoteParticipants.map((p) => p.identity),
      audioTracks: audioTracks.map((t) => ({
        identity: t.participant.identity,
        isLocal: t.participant.isLocal,
        isSubscribed: isTrackReference(t) ? t.publication.isSubscribed : false,
        isMuted: isTrackReference(t) ? t.publication.isMuted : true,
        trackSid: isTrackReference(t) ? t.publication.trackSid : null,
      })),
    });
  }, [
    connectionState,
    audioSessionReady,
    isMicrophoneEnabled,
    isCameraEnabled,
    remoteParticipants,
    audioTracks,
    isTrackReference,
  ]);

  // Ensure local microphone is enabled once room reaches Connected unless user muted manually
  useEffect(() => {
    if (
      connectionState === ConnectionState.Connected &&
      !syncedConnectedMicRef.current &&
      !userToggledMuteRef.current
    ) {
      syncedConnectedMicRef.current = true;
      localParticipant
        .setMicrophoneEnabled(true)
        .then(() => {
          logUserActivity('CALL', 'Synced local microphone ON after Connected');
        })
        .catch((err: any) => {
          logUserActivity('ERROR', 'Failed to sync mic on Connected', {
            error: err?.message || String(err),
          });
        });
    } else if (connectionState !== ConnectionState.Connected) {
      syncedConnectedMicRef.current = false;
    }
  }, [connectionState, localParticipant]);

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
    logUserActivity('CALL', 'Selecting audio output', { outputId, isSpeakerOn });
    AudioSession.selectAudioOutput(outputId)
      .then(() => {
        logUserActivity('CALL', 'Audio output selected', { outputId });
      })
      .catch((err: any) => {
        console.warn('[LIVEKIT] selectAudioOutput error:', err);
        logUserActivity('ERROR', 'selectAudioOutput failed', {
          outputId,
          error: err?.message || String(err),
        });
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
      const next = !isMicrophoneEnabled;
      userToggledMuteRef.current = true;
      logUserActivity('CALL', 'Toggling microphone', { nextEnabled: next });
      await localParticipant.setMicrophoneEnabled(next);
    } catch (err: any) {
      console.warn('[LIVEKIT] Toggle mic error:', err);
      logUserActivity('ERROR', 'Toggle mic failed', {
        error: err?.message || String(err),
      });
    }
  };

  const handleToggleCamera = async () => {
    try {
      const next = !isCameraEnabled;
      logUserActivity('CALL', 'Toggling camera', { nextEnabled: next });
      await localParticipant.setCameraEnabled(next);
    } catch (err: any) {
      console.warn('[LIVEKIT] Toggle camera error:', err);
      logUserActivity('ERROR', 'Toggle camera failed', {
        error: err?.message || String(err),
      });
    }
  };

  const handleToggleSpeaker = () => {
    setIsSpeakerOn((prev) => {
      const next = !prev;
      logUserActivity('CALL', 'User toggled speaker button', { nextSpeakerOn: next });
      return next;
    });
  };

  const handleFlipCamera = async () => {
    try {
      const pub = localParticipant.getTrackPublication(Track.Source.Camera);
      const track = pub?.track;
      if (track && track instanceof LocalVideoTrack) {
        const nextIsFront = !isFrontCamera;
        logUserActivity('CALL', 'Flipping camera', {
          facingMode: nextIsFront ? 'user' : 'environment',
        });
        await track.restartTrack({
          facingMode: nextIsFront ? 'user' : 'environment',
        });
        setIsFrontCamera(nextIsFront);
      }
    } catch (err: any) {
      console.warn('[LIVEKIT] Flip camera error:', err);
      logUserActivity('ERROR', 'Flip camera failed', {
        error: err?.message || String(err),
      });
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
          {connectionError ? (
            <Text
              style={[
                typography.caption,
                {
                  color: '#FCA5A5',
                  marginTop: spacing.sm,
                  textAlign: 'center',
                },
              ]}
            >
              {connectionError}
            </Text>
          ) : null}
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
          onToggleSpeaker={handleToggleSpeaker}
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
  const [audioSessionReady, setAudioSessionReady] = useState(false);
  const sessionKey = `${serverUrl}::${token}`;
  const [connectionErrorState, setConnectionErrorState] = useState<{
    key: string;
    message: string;
  } | null>(null);
  const connectionError =
    connectionErrorState?.key === sessionKey ? connectionErrorState.message : null;
  const wasConnectedRef = useRef(false);
  const onEndCallRef = useRef(onEndCall);
  const lk = getLiveKitModule();

  useEffect(() => {
    onEndCallRef.current = onEndCall;
  }, [onEndCall]);

  useEffect(() => {
    const registered = ensureLiveKitGlobalsRegistered();
    logUserActivity('CALL', 'LiveKitCallPanel ensured globals', {
      globalsRegistered: registered,
      hasNavigatorMediaDevices: Boolean((globalThis as any)?.navigator?.mediaDevices),
      hasRTCPeerConnection: Boolean((globalThis as any)?.RTCPeerConnection),
    });
  }, []);

  useEffect(() => {
    wasConnectedRef.current = false;
  }, [sessionKey]);

  const handleRoomConnected = useCallback(() => {
    wasConnectedRef.current = true;
    setConnectionErrorState(null);
    logUserActivity('CALL', 'LiveKitRoom connected', { serverUrl, callType });
  }, [serverUrl, callType]);

  const handleRoomError = useCallback(
    (err: Error) => {
      const msg = err?.message || String(err);
      setConnectionErrorState({ key: sessionKey, message: msg });
      logUserActivity('ERROR', `LiveKitRoom error: ${msg}`);
      showToast({
        title: 'Call Audio Connection Issue',
        subtitle: msg,
        variant: 'error',
      });
    },
    [sessionKey, showToast],
  );

  const handleMediaDeviceFailure = useCallback(
    (failure: unknown) => {
      const msg = `Media device failure: ${String(failure)}`;
      setConnectionErrorState({ key: sessionKey, message: msg });
      logUserActivity('ERROR', 'LiveKit media device failure', { failure: String(failure) });
      showToast({
        title: 'Microphone Access Error',
        subtitle: 'Check microphone permission and rebuild the Android dev client.',
        variant: 'error',
      });
    },
    [sessionKey, showToast],
  );

  const handleRoomDisconnected = useCallback(() => {
    logUserActivity('CALL', 'LiveKitRoom disconnected', {
      wasConnected: wasConnectedRef.current,
    });
    if (wasConnectedRef.current) {
      wasConnectedRef.current = false;
      onEndCallRef.current();
    }
  }, []);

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
        const micResult = results[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
        const camResult =
          callType === 'video'
            ? results[PermissionsAndroid.PERMISSIONS.CAMERA]
            : 'not_required';
        const micGranted = micResult === PermissionsAndroid.RESULTS.GRANTED;

        logUserActivity('CALL', 'Android media permissions result', {
          callType,
          micResult,
          camResult,
          micGranted,
        });

        if (!micGranted && active) {
          showToast({
            title: 'Microphone Permission Required',
            subtitle: 'Allow Microphone access in Android Settings so your voice can be heard.',
            variant: 'error',
          });
        }
      } catch (err: any) {
        console.warn('[LIVEKIT] Android permission request failed:', err);
        logUserActivity('ERROR', 'Android media permission request threw', {
          error: err?.message || String(err),
        });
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

  // Configure & start AudioSession BEFORE connecting LiveKitRoom
  useEffect(() => {
    if (!lk || !permissionsReady) return;
    let mounted = true;
    const { AudioSession, AndroidAudioTypePresets } = lk;

    const startAudio = async () => {
      try {
        logUserActivity('CALL', 'AudioSession configuring & starting before room connect', {
          callType,
        });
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
        let outputs: string[] = [];
        try {
          outputs = await AudioSession.getAudioOutputs();
        } catch {
          outputs = [];
        }
        logUserActivity('CALL', 'AudioSession started successfully', {
          callType,
          availableOutputs: outputs,
        });
      } catch (err: any) {
        console.warn('[LIVEKIT] AudioSession setup error:', err);
        logUserActivity('ERROR', 'AudioSession setup failed', {
          error: err?.message || String(err),
        });
      } finally {
        if (mounted) {
          setAudioSessionReady(true);
        }
      }
    };

    startAudio();
    return () => {
      mounted = false;
      setAudioSessionReady(false);
      logUserActivity('CALL', 'AudioSession stopping');
      AudioSession.stopAudioSession().catch(() => {});
    };
  }, [lk, permissionsReady, callType]);

  if (!lk) {
    logUserActivity('ERROR', 'LiveKitCallPanel: getLiveKitModule() returned null');
    return null;
  }

  const { LiveKitRoom } = lk;
  const shouldConnect = permissionsReady && audioSessionReady;
  let tokenMeta: Record<string, unknown> | null = null;
  try {
    const payloadPart = token?.split('.')?.[1];
    if (payloadPart && typeof atob === 'function') {
      const normalized = payloadPart.replace(/-/g, '+').replace(/_/g, '/');
      const parsed = JSON.parse(atob(normalized));
      tokenMeta = {
        iss: parsed?.iss,
        sub: parsed?.sub,
        room: parsed?.video?.room,
        exp: parsed?.exp,
      };
    }
  } catch {
    tokenMeta = null;
  }
  logUserActivity('CALL', 'LiveKitCallPanel mounting LiveKitRoom', {
    serverUrl,
    hasToken: Boolean(token),
    tokenLength: token?.length || 0,
    tokenMeta,
    permissionsReady,
    audioSessionReady,
    shouldConnect,
    callType,
  });

  return (
    <LiveKitRoom
      serverUrl={serverUrl}
      token={token}
      connect={shouldConnect}
      audio={true}
      video={callType === 'video'}
      onConnected={handleRoomConnected}
      onError={handleRoomError}
      onMediaDeviceFailure={handleMediaDeviceFailure}
      onDisconnected={handleRoomDisconnected}
    >
      <LiveKitRoomStage
        lk={lk}
        callType={callType}
        statusLabel={statusLabel}
        peer={peer}
        bottomInset={bottomInset}
        topInset={topInset}
        audioSessionReady={audioSessionReady}
        connectionError={connectionError}
        onEndCall={onEndCall}
      />
    </LiveKitRoom>
  );
};

const styles = StyleSheet.create({
  stageContainer: {
    flex: 1,
    backgroundColor: '#0B141A',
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
    backgroundColor: 'rgba(11, 20, 26, 0.65)',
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
    backgroundColor: '#111B21',
  },
  bottomBarWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
