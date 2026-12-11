// src/store/useCallStore.ts
// Global Zustand store managing active voice/video call state across all screens.

import { create } from 'zustand';
import {
  CallPeerSummary,
  CallType,
  LiveKitConnectionInfo,
  requestCallToken,
} from '@/services/callService';
import {
  CallAcceptedEvent,
  CallIncomingEvent,
  CallOutgoingEvent,
  emitAcceptCall,
  emitEndCall,
  emitInitiateCall,
  emitRejectCall,
} from '@/services/socketService';
import { useToastStore } from '@/store/useToastStore';
import { logUserActivity } from '@/utils/activityLogger';

export interface ActiveCallSession {
  callId: string;
  roomName: string;
  callType: CallType;
  direction: 'outgoing' | 'incoming';
  status: 'ringing' | 'ongoing';
  peer: CallPeerSummary;
  livekit: LiveKitConnectionInfo | null;
  answeredAt: string | null;
}

interface CallStoreState {
  activeCall: ActiveCallSession | null;
  isBusyAction: boolean;
  callHistoryVersion: number;

  startOutgoingCall: (peer: CallPeerSummary, callType: CallType) => void;
  applyOutgoingCall: (event: CallOutgoingEvent) => void;
  applyIncomingCall: (event: CallIncomingEvent) => void;
  applyCallAccepted: (event: CallAcceptedEvent) => void;
  clearActiveCall: (toastMessage?: string) => void;
  acceptIncomingCall: () => void;
  rejectIncomingCall: () => void;
  endActiveCall: () => void;
  bumpCallHistory: () => void;
}

export const useCallStore = create<CallStoreState>((set, get) => ({
  activeCall: null,
  isBusyAction: false,
  callHistoryVersion: 0,

  startOutgoingCall: (peer, callType) => {
    const current = get().activeCall;
    if (current) {
      logUserActivity('CALL', 'Blocked outgoing call: already in active call', {
        activeCallId: current.callId,
        activeStatus: current.status,
        attemptedPeerId: peer?.id,
        callType,
      });
      useToastStore.getState().showToast({
        title: 'Call in Progress',
        subtitle: 'You are already in an active call.',
        variant: 'error',
      });
      return;
    }

    if (!peer?.id) {
      logUserActivity('CALL', 'Aborted outgoing call: missing peer.id', { peer, callType });
      useToastStore.getState().showToast({
        title: 'Cannot Start Call',
        subtitle: 'Invalid contact for call.',
        variant: 'error',
      });
      return;
    }

    logUserActivity('CALL', `Initiating outgoing ${callType} call`, {
      peerId: peer.id,
      peerName: peer.fullName,
      peerHandle: peer.userId || null,
    });

    // Optimistic ringing overlay while server creates call record & LiveKit token
    set({
      isBusyAction: true,
      activeCall: {
        callId: '',
        roomName: '',
        callType,
        direction: 'outgoing',
        status: 'ringing',
        peer,
        livekit: null,
        answeredAt: null,
      },
    });

    emitInitiateCall(peer.id, callType, (ack) => {
      set({ isBusyAction: false });
      logUserActivity('CALL', 'Received call:initiate ack', {
        success: ack?.success,
        callId: ack?.call?.id,
        roomName: ack?.call?.roomName,
        livekitConfigured: ack?.livekit?.configured,
        livekitUrl: ack?.livekit?.url || null,
        hasLivekitToken: Boolean(ack?.livekit?.token),
        tokenLength: ack?.livekit?.token?.length || 0,
        reason: ack?.reason,
        message: ack?.message,
      });
      if (!ack?.success || !ack.call) {
        logUserActivity('ERROR', 'Outgoing call failed in call:initiate ack', {
          peerId: peer.id,
          reason: ack?.reason || null,
          message: ack?.message || 'No ack.call returned',
        });
        set({ activeCall: null });
        if (ack?.message) {
          useToastStore.getState().showToast({
            title: 'Call Failed',
            subtitle: ack.message,
            variant: 'error',
          });
        }
        return;
      }

      set((state) => {
        if (!state.activeCall || state.activeCall.direction !== 'outgoing') {
          logUserActivity('CALL', 'Skipped call:initiate state merge (activeCall changed)', {
            ackCallId: ack.call?.id,
            hasActiveCall: Boolean(state.activeCall),
            direction: state.activeCall?.direction || null,
          });
          return state;
        }
        logUserActivity('CALL', 'Outgoing call session hydrated from ack (status=ringing)', {
          callId: ack.call!.id,
          roomName: ack.call!.roomName,
          livekitUrl: ack.livekit?.url || null,
          hasToken: Boolean(ack.livekit?.token),
        });
        return {
          activeCall: {
            ...state.activeCall,
            callId: ack.call!.id,
            roomName: ack.call!.roomName,
            livekit: ack.livekit || state.activeCall.livekit,
          },
        };
      });
    });
  },

  applyOutgoingCall: (event) => {
    logUserActivity('CALL', 'applyOutgoingCall updating store', {
      callId: event.callId,
      roomName: event.roomName,
      callType: event.callType,
      status: event.status === 'ongoing' ? 'ongoing' : 'ringing',
      peerId: event.peer?.id,
      peerName: event.peer?.fullName,
      livekitConfigured: Boolean(event.livekit?.configured),
      livekitUrl: event.livekit?.url || null,
      hasToken: Boolean(event.livekit?.token),
    });
    set((state) => ({
      isBusyAction: false,
      activeCall: {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        direction: 'outgoing',
        status: event.status === 'ongoing' ? 'ongoing' : 'ringing',
        peer: event.peer,
        livekit: event.livekit,
        answeredAt: state.activeCall?.answeredAt || null,
      },
    }));
  },

  applyIncomingCall: (event) => {
    const current = get().activeCall;
    if (current && current.callId && current.callId !== event.callId) {
      logUserActivity('CALL', 'Ignored incoming call: another active call in progress', {
        incomingCallId: event.callId,
        currentCallId: current.callId,
        currentStatus: current.status,
      });
      return;
    }

    logUserActivity('CALL', 'applyIncomingCall setting incoming ringing state', {
      callId: event.callId,
      roomName: event.roomName,
      callType: event.callType,
      callerId: event.caller?.id,
      callerName: event.caller?.fullName,
    });
    set({
      isBusyAction: false,
      activeCall: {
        callId: event.callId,
        roomName: event.roomName,
        callType: event.callType,
        direction: 'incoming',
        status: 'ringing',
        peer: event.caller,
        livekit: null,
        answeredAt: null,
      },
    });
  },

  applyCallAccepted: (event) => {
    let applied = false;
    set((state) => {
      if (!state.activeCall || state.activeCall.callId !== event.callId) {
        logUserActivity('CALL', 'Ignored applyCallAccepted: activeCall mismatch', {
          eventCallId: event.callId,
          activeCallId: state.activeCall?.callId || null,
        });
        return state;
      }
      applied = true;
      const mergedLivekit = event.livekit || state.activeCall.livekit;
      logUserActivity('CALL', 'Call status transition: ringing -> ongoing', {
        callId: event.callId,
        direction: state.activeCall.direction,
        callType: state.activeCall.callType,
        acceptedBy: event.acceptedBy,
        answeredAt: event.answeredAt || new Date().toISOString(),
        livekitConfigured: Boolean(mergedLivekit?.configured),
        livekitUrl: mergedLivekit?.url || null,
        hasToken: Boolean(mergedLivekit?.token),
      });
      return {
        isBusyAction: false,
        activeCall: {
          ...state.activeCall,
          status: 'ongoing',
          answeredAt: event.answeredAt || new Date().toISOString(),
          livekit: mergedLivekit,
        },
      };
    });

    if (!applied) return;

    // Ensure caller/receiver always has a LiveKit token if it wasn't on the event
    const active = get().activeCall;
    if (active && active.callId === event.callId && !active.livekit?.token) {
      logUserActivity('CALL', 'Requesting fallback LiveKit token via POST /calls/token', {
        callId: event.callId,
      });
      requestCallToken(event.callId).then((res) => {
        logUserActivity('CALL', 'Fallback /calls/token response', {
          callId: event.callId,
          success: res.success,
          livekitConfigured: res.livekit?.configured,
          livekitUrl: res.livekit?.url || null,
          hasToken: Boolean(res.livekit?.token),
          tokenLength: res.livekit?.token?.length || 0,
          message: res.message,
        });
        if (res.success && res.livekit) {
          set((state) => {
            if (!state.activeCall || state.activeCall.callId !== event.callId) {
              return state;
            }
            return {
              activeCall: {
                ...state.activeCall,
                livekit: res.livekit || null,
              },
            };
          });
        } else {
          logUserActivity('ERROR', 'Fallback /calls/token failed to provide LiveKit credentials', {
            callId: event.callId,
            message: res.message || null,
          });
        }
      });
    }
  },

  clearActiveCall: (toastMessage) => {
    const prev = get().activeCall;
    const elapsedSec = prev?.answeredAt
      ? Math.max(0, Math.round((Date.now() - new Date(prev.answeredAt).getTime()) / 1000))
      : 0;
    logUserActivity('CALL', 'Clearing active call session', {
      callId: prev?.callId || null,
      roomName: prev?.roomName || null,
      direction: prev?.direction || null,
      callType: prev?.callType || null,
      previousStatus: prev?.status || null,
      elapsedSec,
      toastMessage: toastMessage || null,
    });
    set((state) => ({
      activeCall: null,
      isBusyAction: false,
      callHistoryVersion: state.callHistoryVersion + 1,
    }));
    if (toastMessage) {
      useToastStore.getState().showToast({
        title: toastMessage,
        variant: 'info',
      });
    }
  },

  acceptIncomingCall: () => {
    const active = get().activeCall;
    if (!active?.callId) {
      logUserActivity('CALL', 'acceptIncomingCall ignored: no activeCall.callId');
      return;
    }

    logUserActivity('CALL', 'User tapped Accept on incoming call', {
      callId: active.callId,
      roomName: active.roomName,
      callType: active.callType,
      from: active.peer?.fullName,
    });
    set({ isBusyAction: true });
    emitAcceptCall(active.callId, (ack) => {
      set({ isBusyAction: false });
      logUserActivity('CALL', 'Received call:accept ack', {
        callId: active.callId,
        success: ack?.success,
        livekitConfigured: ack?.livekit?.configured,
        livekitUrl: ack?.livekit?.url || null,
        hasToken: Boolean(ack?.livekit?.token),
        tokenLength: ack?.livekit?.token?.length || 0,
        message: ack?.message,
      });
      if (!ack?.success) {
        logUserActivity('ERROR', 'Accept incoming call failed', {
          callId: active.callId,
          message: ack?.message || 'Unable to accept call',
        });
        get().clearActiveCall(ack?.message || 'Unable to accept call');
        return;
      }
      if (ack.livekit) {
        logUserActivity('CALL', 'Incoming call status transition: ringing -> ongoing (via accept ack)', {
          callId: active.callId,
          livekitConfigured: ack.livekit.configured,
          livekitUrl: ack.livekit.url || null,
          hasToken: Boolean(ack.livekit.token),
        });
        set((state) => ({
          activeCall: state.activeCall
            ? {
                ...state.activeCall,
                status: 'ongoing',
                answeredAt: state.activeCall.answeredAt || new Date().toISOString(),
                livekit: ack.livekit || null,
              }
            : null,
        }));
      }
    });
  },

  rejectIncomingCall: () => {
    const active = get().activeCall;
    if (!active?.callId) {
      logUserActivity('CALL', 'rejectIncomingCall cleared pending call without callId');
      set({ activeCall: null, isBusyAction: false });
      return;
    }

    logUserActivity('CALL', 'User tapped Decline on incoming call', {
      callId: active.callId,
      callType: active.callType,
      from: active.peer?.fullName,
    });
    emitRejectCall(active.callId);
    get().clearActiveCall();
  },

  endActiveCall: () => {
    const active = get().activeCall;
    if (!active?.callId) {
      logUserActivity('CALL', 'endActiveCall cleared pending call without callId');
      set({ activeCall: null, isBusyAction: false });
      return;
    }

    logUserActivity('CALL', 'User tapped End/Cancel call', {
      callId: active.callId,
      roomName: active.roomName,
      direction: active.direction,
      callType: active.callType,
      status: active.status,
    });
    emitEndCall(active.callId);
    get().clearActiveCall();
  },

  bumpCallHistory: () => {
    set((state) => ({ callHistoryVersion: state.callHistoryVersion + 1 }));
  },
}));
