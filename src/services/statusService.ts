// src/services/statusService.ts
// REST API helpers and TypeScript interfaces for WhatsApp-style Status updates.

import { Platform } from 'react-native';
import { API_BASE_URL } from '@/constants/api';
import { getToken } from '@/services/storage';
import { logUserActivity } from '@/utils/activityLogger';

export interface StatusAuthorSummary {
  id: string;
  fullName: string;
  name?: string;
  userId?: string;
  avatarUrl?: string | null;
}

export interface StatusViewerItem {
  userId: string;
  fullName: string;
  name?: string;
  handle?: string;
  avatarUrl?: string | null;
  viewedAt: string | null;
}

export interface StatusItem {
  id: string;
  _id?: string;
  userId: string;
  user: StatusAuthorSummary;
  type: 'text' | 'image';
  text: string;
  mediaUrl: string | null;
  backgroundColors: [string, string] | string[];
  viewers: StatusViewerItem[];
  viewsCount: number;
  hasViewed: boolean;
  createdAt: string | null;
  expiresAt: string | null;
}

export interface StatusUserBucket {
  user: StatusAuthorSummary;
  statuses: StatusItem[];
  latestAt: string | null;
  hasUnviewed: boolean;
}

export interface StatusFeedData {
  myStatuses: StatusItem[];
  updates: StatusUserBucket[];
}

export interface StatusFeedResponse {
  success: boolean;
  message?: string;
  data?: StatusFeedData;
}

export interface StatusMutationResponse {
  success: boolean;
  message?: string;
  data?: StatusItem;
}

const resolveAuthToken = async (authToken?: string | null): Promise<string | null> => {
  return authToken || (await getToken());
};

export const fetchStatuses = async (
  authToken?: string | null,
): Promise<StatusFeedResponse> => {
  try {
    const token = await resolveAuthToken(authToken);
    if (!token) {
      return {
        success: false,
        message: 'Authentication required',
        data: { myStatuses: [], updates: [] },
      };
    }

    const response = await fetch(`${API_BASE_URL}/statuses`, {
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
        message: json.message || 'Failed to load statuses',
        data: { myStatuses: [], updates: [] },
      };
    }

    return {
      success: true,
      data: {
        myStatuses: Array.isArray(json.data?.myStatuses) ? json.data.myStatuses : [],
        updates: Array.isArray(json.data?.updates) ? json.data.updates : [],
      },
    };
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Network error while loading statuses',
      data: { myStatuses: [], updates: [] },
    };
  }
};

export const createTextStatus = async (
  payload: {
    text: string;
    backgroundColors?: readonly [string, string];
  },
  authToken?: string | null,
): Promise<StatusMutationResponse> => {
  try {
    const token = await resolveAuthToken(authToken);
    if (!token) {
      return { success: false, message: 'Authentication required' };
    }

    const response = await fetch(`${API_BASE_URL}/statuses`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        type: 'text',
        text: payload.text,
        backgroundColors: payload.backgroundColors,
      }),
    });

    const json = await response.json();
    if (!response.ok || !json.success) {
      return {
        success: false,
        message: json.message || 'Failed to post status',
      };
    }

    logUserActivity('API', 'Posted text status update', {
      statusId: json.data?.id,
    });
    return {
      success: true,
      message: json.message,
      data: json.data,
    };
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Network error while posting status',
    };
  }
};

const uploadStatusFormData = (
  endpoint: string,
  formData: FormData,
  token: string,
): Promise<StatusMutationResponse> => {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as StatusMutationResponse;
        if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
          resolve(parsed);
        } else {
          resolve({
            success: false,
            message: parsed?.message || `Status upload failed (HTTP ${xhr.status})`,
          });
        }
      } catch {
        resolve({
          success: false,
          message: `Status upload failed (HTTP ${xhr.status}): invalid server response`,
        });
      }
    };

    xhr.onerror = () => {
      resolve({
        success: false,
        message: 'Network error while uploading status photo.',
      });
    };

    xhr.ontimeout = () => {
      resolve({
        success: false,
        message: 'Status upload timed out. Please try again.',
      });
    };

    xhr.timeout = 60000;
    xhr.send(formData);
  });
};

export const createImageStatus = async (
  payload: {
    uri: string;
    name: string;
    mimeType: string;
    caption?: string;
    backgroundColors?: readonly [string, string];
    webFile?: any;
  },
  authToken?: string | null,
): Promise<StatusMutationResponse> => {
  try {
    const token = await resolveAuthToken(authToken);
    if (!token) {
      return { success: false, message: 'Authentication required' };
    }

    const endpoint = `${API_BASE_URL}/statuses`;
    const safeMimeType =
      payload.mimeType && payload.mimeType.includes('/')
        ? payload.mimeType
        : 'image/jpeg';
    const safeUri =
      Platform.OS !== 'web' && payload.uri.startsWith('/')
        ? `file://${payload.uri}`
        : payload.uri;

    const formData = new FormData();
    if (Platform.OS === 'web') {
      if (payload.webFile) {
        formData.append('file', payload.webFile, payload.name);
      } else {
        const blobRes = await fetch(safeUri);
        const blob = await blobRes.blob();
        formData.append('file', blob, payload.name);
      }
    } else {
      formData.append('file', {
        uri: safeUri,
        name: payload.name,
        type: safeMimeType,
      } as any);
    }

    formData.append('type', 'image');
    if (payload.caption?.trim()) {
      formData.append('caption', payload.caption.trim());
    }
    if (payload.backgroundColors) {
      formData.append('backgroundColors', JSON.stringify(payload.backgroundColors));
    }

    const result = await uploadStatusFormData(endpoint, formData, token);
    if (result.success) {
      logUserActivity('API', 'Posted photo status update', {
        statusId: result.data?.id,
      });
    }
    return result;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to upload status photo',
    };
  }
};

export const markStatusViewed = async (
  statusId: string,
  authToken?: string | null,
): Promise<{
  success: boolean;
  data?: { statusId: string; hasViewed: boolean; viewsCount: number };
  message?: string;
}> => {
  if (!statusId) return { success: false, message: 'Missing statusId' };

  try {
    const token = await resolveAuthToken(authToken);
    if (!token) {
      return { success: false, message: 'Authentication required' };
    }

    const response = await fetch(`${API_BASE_URL}/statuses/${statusId}/view`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    return await response.json();
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to mark status viewed',
    };
  }
};

export const deleteStatus = async (
  statusId: string,
  authToken?: string | null,
): Promise<{ success: boolean; message?: string }> => {
  if (!statusId) return { success: false, message: 'Missing statusId' };

  try {
    const token = await resolveAuthToken(authToken);
    if (!token) {
      return { success: false, message: 'Authentication required' };
    }

    const response = await fetch(`${API_BASE_URL}/statuses/${statusId}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const json = await response.json();
    if (response.ok && json.success) {
      logUserActivity('API', 'Deleted status update', { statusId });
    }
    return json;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to delete status',
    };
  }
};
