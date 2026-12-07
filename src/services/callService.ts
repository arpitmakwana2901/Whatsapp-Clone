// src/services/callService.ts
// REST API helpers and TypeScript interfaces for TAVRA Voice & Video Calling.

import { API_BASE_URL } from '@/constants/api';
import { getToken } from '@/services/storage';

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
      return { success: false, data: [], message: 'Authentication required' };
    }

    const response = await fetch(`${API_BASE_URL}/calls?limit=${limit}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      return {
        success: false,
        data: [],
        message: json.message || 'Failed to load call history',
      };
    }

    return {
      success: true,
      data: Array.isArray(json.data) ? json.data : [],
    };
  } catch (error: any) {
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
      return { success: false, message: 'Authentication required' };
    }

    const response = await fetch(`${API_BASE_URL}/calls/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ callId }),
    });

    const json = await response.json();
    return json;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to fetch call token',
    };
  }
};
