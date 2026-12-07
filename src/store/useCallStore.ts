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
        hasLivekitToken: Boolean(ack?.livekit?.token),
        reason: ack?.reason,
        message: ack?.message,
      });
      if (!ack?.success || !ack.call) {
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
          return state;
        }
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
      return;
    }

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
    set((state) => {
      if (!state.activeCall || state.activeCall.callId !== event.callId) {
        return state;
      }
      return {
        isBusyAction: false,
        activeCall: {
          ...state.activeCall,
          status: 'ongoing',
          answeredAt: event.answeredAt || new Date().toISOString(),
          livekit: event.livekit || state.activeCall.livekit,
        },
      };
    });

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
          hasToken: Boolean(res.livekit?.token),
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
        }
      });
    }
  },

  clearActiveCall: (toastMessage) => {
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
    if (!active?.callId) return;

    logUserActivity('CALL', 'User tapped Accept on incoming call', {
      callId: active.callId,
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
        hasToken: Boolean(ack?.livekit?.token),
        message: ack?.message,
      });
      if (!ack?.success) {
        get().clearActiveCall(ack?.message || 'Unable to accept call');
        return;
      }
      if (ack.livekit) {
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
      set({ activeCall: null, isBusyAction: false });
      return;
    }

    logUserActivity('CALL', 'User tapped Decline on incoming call', { callId: active.callId });
    emitRejectCall(active.callId);
    get().clearActiveCall();
  },

  endActiveCall: () => {
    const active = get().activeCall;
    if (!active?.callId) {
      set({ activeCall: null, isBusyAction: false });
      return;
    }

    logUserActivity('CALL', 'User tapped End/Cancel call', {
      callId: active.callId,
      status: active.status,
    });
    emitEndCall(active.callId);
    get().clearActiveCall();
  },

  bumpCallHistory: () => {
    set((state) => ({ callHistoryVersion: state.callHistoryVersion + 1 }));
  },
}));
