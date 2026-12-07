// src/components/call/CallManager.tsx
// Global Socket.IO call listener & LiveKit runtime initializer mounted in RootLayout.

import React, { useEffect } from 'react';
import * as Haptics from 'expo-haptics';

import { CallOverlayModal } from '@/components/call/CallOverlayModal';
import { useAuth } from '@/context/AuthContext';
import {
  ensureLiveKitGlobalsRegistered,
  isLiveKitNativeAvailable,
} from '@/services/livekitRuntime';
import {
  onCallAccepted,
  onCallBusy,
  onCallEnded,
  onCallError,
  onCallIncoming,
  onCallMissed,
  onCallOutgoing,
  onCallRejected,
} from '@/services/socketService';
import { useCallStore } from '@/store/useCallStore';
import { logUserActivity } from '@/utils/activityLogger';

export const CallManager: React.FC = () => {
  const { token, isLoading } = useAuth();

  useEffect(() => {
    const registered = ensureLiveKitGlobalsRegistered();
    logUserActivity('CALL', 'CallManager initialized LiveKit runtime', {
      nativeAvailable: isLiveKitNativeAvailable(),
      globalsRegistered: registered,
    });
  }, []);

  useEffect(() => {
    if (isLoading || !token) return;

    const store = useCallStore.getState();

    const unsubOutgoing = onCallOutgoing((event) => {
      logUserActivity('CALL', 'Socket event call:outgoing', {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        livekitConfigured: event.livekit?.configured,
        hasToken: Boolean(event.livekit?.token),
      });
      store.applyOutgoingCall(event);
    });

    const unsubIncoming = onCallIncoming((event) => {
      logUserActivity('CALL', 'Socket event call:incoming', {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        callerId: event.caller?.id,
        callerName: event.caller?.fullName,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      store.applyIncomingCall(event);
    });

    const unsubAccepted = onCallAccepted((event) => {
      logUserActivity('CALL', 'Socket event call:accepted', {
        callId: event.callId,
        acceptedBy: event.acceptedBy,
        livekitConfigured: event.livekit?.configured,
        hasToken: Boolean(event.livekit?.token),
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      store.applyCallAccepted(event);
    });

    const unsubRejected = onCallRejected((event) => {
      logUserActivity('CALL', 'Socket event call:rejected', { callId: event.callId });
      if (useCallStore.getState().activeCall?.callId === event.callId) {
        store.clearActiveCall('Call declined');
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubEnded = onCallEnded((event) => {
      logUserActivity('CALL', 'Socket event call:ended', {
        callId: event.callId,
        status: event.status,
        durationSec: event.durationSec,
      });
      if (useCallStore.getState().activeCall?.callId === event.callId) {
        const msg = event.status === 'cancelled' ? 'Call cancelled' : 'Call ended';
        store.clearActiveCall(msg);
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubMissed = onCallMissed((event) => {
      logUserActivity('CALL', 'Socket event call:missed', { callId: event.callId });
      if (useCallStore.getState().activeCall?.callId === event.callId) {
        store.clearActiveCall('No answer (Missed call)');
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubBusy = onCallBusy((event) => {
      logUserActivity('CALL', 'Socket event call:busy', {
        receiverId: event.receiverId,
        message: event.message,
      });
      store.clearActiveCall(event.message || 'User is busy on another call');
    });

    const unsubError = onCallError((event) => {
      logUserActivity('ERROR', 'Socket event call:error', event);
      if (useCallStore.getState().activeCall) {
        store.clearActiveCall(event.message || 'Call failed');
      }
    });

    return () => {
      unsubOutgoing();
      unsubIncoming();
      unsubAccepted();
      unsubRejected();
      unsubEnded();
      unsubMissed();
      unsubBusy();
      unsubError();
    };
  }, [isLoading, token]);

  return <CallOverlayModal />;
};
