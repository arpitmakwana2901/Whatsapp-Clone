// src/services/callService.ts
// REST API helpers and TypeScript interfaces for TAVRA Voice & Video Calling.

import { API_BASE_URL } from '@/constants/api';
import { getToken } from '@/services/storage';
import { logUserActivity } from '@/utils/activityLogger';

export type CallType = 'voice' | 'video';

export type CallStatus =
  | 'ringing'
  | 'ongoing'
  | 'ended'
  | 'missed'
  | 'rejected'
  | 'busy'
  | 'cancelled';

export interface LiveKitConnectionInfo {
  configured: boolean;
  url: string | null;
  token: string | null;
}

export interface CallPeerSummary {
  id: string;
  _id?: string;
  fullName: string;
  name?: string;
  userId?: string;
  mobileNumber?: string | null;
  avatarUrl?: string | null;
}

export interface CallHistoryItem {
  id: string;
  _id: string;
  callType: CallType;
  status: CallStatus;
  direction: 'incoming' | 'outgoing';
  isMissed: boolean;
  roomName: string;
  durationSec: number;
  initiatedAt: string;
  answeredAt: string | null;
  endedAt: string | null;
  peer: CallPeerSummary | null;
}

export const fetchCallHistory = async (
  authToken?: string | null,
  limit = 50,
): Promise<{ success: boolean; data: CallHistoryItem[]; message?: string }> => {
  try {
    const token = authToken || (await getToken());
    if (!token) {
      logUserActivity('CALL', 'fetchCallHistory skipped: missing auth token');
      return { success: false, data: [], message: 'Authentication required' };
    }

    logUserActivity('CALL', 'Fetching call history via GET /calls', { limit });
    const response = await fetch(`${API_BASE_URL}/calls?limit=${limit}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      logUserActivity('ERROR', 'GET /calls failed', {
        httpStatus: response.status,
        message: json?.message || 'Failed to load call history',
      });
      return {
        success: false,
        data: [],
        message: json.message || 'Failed to load call history',
      };
    }

    const items = Array.isArray(json.data) ? json.data : [];
    logUserActivity('CALL', 'GET /calls succeeded', {
      count: items.length,
      missedCount: items.filter((c: CallHistoryItem) => c.isMissed || c.status === 'missed').length,
    });
    return {
      success: true,
      data: items,
    };
  } catch (error: any) {
    logUserActivity('ERROR', 'GET /calls network exception', {
      error: error?.message || String(error),
    });
    return {
      success: false,
      data: [],
      message: error?.message || 'Network error loading call history',
    };
  }
};

export const requestCallToken = async (
  callId: string,
  authToken?: string | null,
): Promise<{
  success: boolean;
  livekit?: LiveKitConnectionInfo;
  roomName?: string;
  message?: string;
}> => {
  try {
    const token = authToken || (await getToken());
    if (!token) {
      logUserActivity('CALL', 'requestCallToken skipped: missing auth token', { callId });
      return { success: false, message: 'Authentication required' };
    }

    logUserActivity('CALL', 'Requesting LiveKit token via POST /calls/token', { callId });
    const response = await fetch(`${API_BASE_URL}/calls/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ callId }),
    });

    const json = await response.json();
    logUserActivity('CALL', 'POST /calls/token response', {
      callId,
      httpStatus: response.status,
      success: Boolean(json?.success),
      callStatus: json?.status || null,
      roomName: json?.roomName || null,
      livekitConfigured: Boolean(json?.livekit?.configured),
      livekitUrl: json?.livekit?.url || null,
      hasToken: Boolean(json?.livekit?.token),
      tokenLength: json?.livekit?.token?.length || 0,
      message: json?.message || null,
    });
    return json;
  } catch (error: any) {
    logUserActivity('ERROR', 'POST /calls/token exception', {
      callId,
      error: error?.message || String(error),
    });
    return {
      success: false,
      message: error?.message || 'Failed to fetch call token',
    };
  }
};
