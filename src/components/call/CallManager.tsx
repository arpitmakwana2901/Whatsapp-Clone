// src/components/call/CallManager.tsx
// Global Socket.IO call listener & LiveKit runtime initializer mounted in RootLayout.

import React, { useEffect } from 'react';
import * as Haptics from 'expo-haptics';

import { CallOverlayModal } from '@/components/call/CallOverlayModal';
import { useAuth } from '@/context/AuthContext';
import {
  ensureLiveKitGlobalsRegistered,
  getLiveKitRuntimeDiagnostics,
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
      ...getLiveKitRuntimeDiagnostics(),
      globalsRegistered: registered,
    });
  }, []);

  useEffect(() => {
    if (isLoading || !token) return;

    const store = useCallStore.getState();
    logUserActivity('CALL', 'CallManager subscribed to Socket.IO call events');

    const unsubOutgoing = onCallOutgoing((event) => {
      logUserActivity('CALL', 'Socket event call:outgoing', {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        status: event.status,
        peerId: event.peer?.id,
        peerName: event.peer?.fullName,
        livekitConfigured: event.livekit?.configured,
        livekitUrl: event.livekit?.url || null,
        hasToken: Boolean(event.livekit?.token),
      });
      store.applyOutgoingCall(event);
    });

    const unsubIncoming = onCallIncoming((event) => {
      logUserActivity('CALL', 'Socket event call:incoming', {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        status: event.status,
        callerId: event.caller?.id,
        callerName: event.caller?.fullName,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      store.applyIncomingCall(event);
    });

    const unsubAccepted = onCallAccepted((event) => {
      logUserActivity('CALL', 'Socket event call:accepted', {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        status: event.status,
        acceptedBy: event.acceptedBy,
        answeredAt: event.answeredAt,
        livekitConfigured: event.livekit?.configured,
        livekitUrl: event.livekit?.url || null,
        hasToken: Boolean(event.livekit?.token),
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      store.applyCallAccepted(event);
    });

    const unsubRejected = onCallRejected((event) => {
      const currentCallId = useCallStore.getState().activeCall?.callId || null;
      logUserActivity('CALL', 'Socket event call:rejected', {
        callId: event.callId,
        rejectedBy: event.rejectedBy || null,
        matchesActiveCall: currentCallId === event.callId,
      });
      if (currentCallId === event.callId) {
        store.clearActiveCall('Call declined');
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubEnded = onCallEnded((event) => {
      const currentCallId = useCallStore.getState().activeCall?.callId || null;
      logUserActivity('CALL', 'Socket event call:ended', {
        callId: event.callId,
        status: event.status,
        durationSec: event.durationSec,
        endedBy: event.endedBy || null,
        matchesActiveCall: currentCallId === event.callId,
      });
      if (currentCallId === event.callId) {
        const msg = event.status === 'cancelled' ? 'Call cancelled' : 'Call ended';
        store.clearActiveCall(msg);
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubMissed = onCallMissed((event) => {
      const currentCallId = useCallStore.getState().activeCall?.callId || null;
      logUserActivity('CALL', 'Socket event call:missed', {
        callId: event.callId,
        matchesActiveCall: currentCallId === event.callId,
      });
      if (currentCallId === event.callId) {
        store.clearActiveCall('No answer (Missed call)');
      } else {
        store.bumpCallHistory();
      }
    });

    const unsubBusy = onCallBusy((event) => {
      logUserActivity('CALL', 'Socket event call:busy', {
        callId: event.callId || null,
        receiverId: event.receiverId,
        callType: event.callType,
        message: event.message,
      });
      store.clearActiveCall(event.message || 'User is busy on another call');
    });

    const unsubError = onCallError((event) => {
      const hasActive = Boolean(useCallStore.getState().activeCall);
      logUserActivity('ERROR', 'Socket event call:error', {
        ...event,
        hasActiveCall: hasActive,
      });
      if (hasActive) {
        store.clearActiveCall(event.message || 'Call failed');
      }
    });

    return () => {
      logUserActivity('CALL', 'CallManager unsubscribed from Socket.IO call events');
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
