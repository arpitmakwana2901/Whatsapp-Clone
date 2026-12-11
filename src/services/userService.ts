// src/services/userService.ts
// Handles API calls to fetch registered users from the Express backend with activity logging

import { API_BASE_URL } from '@/constants/api';
import { AuthUser } from '@/services/authService';
import { uploadMediaFile } from '@/services/messageService';
import { logUserActivity } from '@/utils/activityLogger';

// Interface representing a single user item returned by GET /user
export interface UserItem {
  _id: string;
  name: string;
  fullName?: string;
  userId?: string;
  email?: string | null;
  mobileNumber?: string | null;
  avatarUrl?: string | null;
  about?: string;
  showLastSeen?: boolean;
  isOnline?: boolean;
  lastSeen?: string | null;
}

// Interface for backend response structure: { success, message, data }
export interface GetUsersResponse {
  success: boolean;
  message: string;
  data?: UserItem[];
}

export interface UserStatusData {
  userId: string;
  username?: string;
  fullName?: string;
  name?: string;
  email?: string;
  avatarUrl?: string | null;
  about?: string;
  showLastSeen?: boolean;
  isOnline: boolean;
  lastSeen: string | null;
}

export interface UpdateProfilePayload {
  fullName?: string;
  about?: string;
  avatarUrl?: string | null;
  avatarFile?: {
    uri: string;
    name: string;
    mimeType: string;
    webFile?: any;
  };
  showLastSeen?: boolean;
  showReadReceipts?: boolean;
  notificationsEnabled?: boolean;
}

export interface UpdateProfileResponse {
  success: boolean;
  message: string;
  user?: AuthUser;
}

export interface UserStatusResponse {
  success: boolean;
  message?: string;
  data?: UserStatusData;
}

// Fetch all registered users from backend
export const fetchAllUsers = async (token?: string | null): Promise<GetUsersResponse> => {
  const endpoint = `${API_BASE_URL}/user`;
  logUserActivity('API', 'Fetching user list from backend', { url: endpoint, hasAuthToken: Boolean(token) });

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(endpoint, {
      method: 'GET',
      headers,
    });

    logUserActivity('API', `User list HTTP response received: ${response.status}`);
    const result: GetUsersResponse = await response.json();
    return result;
  } catch (error: any) {
    const message = error?.message || 'Unknown network error';
    logUserActivity('ERROR', `Failed to fetch users: ${message}`, {
      url: endpoint,
      hint: `Check if backend server is running on ${API_BASE_URL}`,
    });
    return {
      success: false,
      message: 'Failed to connect to backend server. Please check if your server is running.',
      data: [],
    };
  }
};

// Fetch real-time online and last seen status for a specific user
export const fetchUserStatus = async (
  userId: string,
  token?: string | null
): Promise<UserStatusResponse> => {
  const endpoint = `${API_BASE_URL}/user/${userId}/status`;
  logUserActivity('API', `Fetching user status for ID: ${userId}`, { url: endpoint });

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(endpoint, {
      method: 'GET',
      headers,
    });

    const result: UserStatusResponse = await response.json();
    return result;
  } catch (error: any) {
    const message = error?.message || 'Unknown network error';
    logUserActivity('ERROR', `Failed to fetch user status for ${userId}: ${message}`, {
      url: endpoint,
    });
    return {
      success: false,
      message,
    };
  }
};

// Update authenticated user's profile (display name, about, avatar photo, privacy toggles)
export const updateUserProfile = async (
  payload: UpdateProfilePayload,
  token?: string | null
): Promise<UpdateProfileResponse> => {
  const endpoint = `${API_BASE_URL}/user/profile`;
  logUserActivity('API', 'Updating user profile on backend', {
    hasAvatarFile: Boolean(payload.avatarFile),
    hasName: payload.fullName !== undefined,
    hasAbout: payload.about !== undefined,
  });

  try {
    let resolvedAvatarUrl = payload.avatarUrl;

    if (payload.avatarFile) {
      const uploadRes = await uploadMediaFile(payload.avatarFile, token);
      if (!uploadRes.success || !uploadRes.data?.mediaUrl) {
        return {
          success: false,
          message: uploadRes.message || 'Failed to upload profile photo.',
        };
      }
      resolvedAvatarUrl = uploadRes.data.mediaUrl;
    }

    const body: Record<string, any> = {};
    if (payload.fullName !== undefined) body.fullName = payload.fullName;
    if (payload.about !== undefined) body.about = payload.about;
    if (resolvedAvatarUrl !== undefined) body.avatarUrl = resolvedAvatarUrl;
    if (payload.showLastSeen !== undefined) body.showLastSeen = payload.showLastSeen;
    if (payload.showReadReceipts !== undefined) body.showReadReceipts = payload.showReadReceipts;
    if (payload.notificationsEnabled !== undefined) {
      body.notificationsEnabled = payload.notificationsEnabled;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(endpoint, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body),
    });

    const result: UpdateProfileResponse = await response.json();
    return result;
  } catch (error: any) {
    const message = error?.message || 'Failed to update profile';
    logUserActivity('ERROR', `Profile update failed: ${message}`);
    return {
      success: false,
      message,
    };
  }
};

// Register Expo push token with the backend for the authenticated user
export const registerPushToken = async (
  pushToken: string,
  authToken?: string | null
): Promise<{ success: boolean; message?: string }> => {
  if (!authToken || !pushToken) {
    return { success: false, message: 'Missing auth or push token' };
  }

  const endpoint = `${API_BASE_URL}/user/push-token`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ token: pushToken }),
    });
    return await response.json();
  } catch (error: any) {
    const message = error?.message || 'Failed to register push token';
    logUserActivity('ERROR', `Push token registration failed: ${message}`);
    return { success: false, message };
  }
};

// Remove Expo push token from the backend (e.g. on logout)
export const removePushToken = async (
  pushToken?: string | null,
  authToken?: string | null
): Promise<{ success: boolean; message?: string }> => {
  if (!authToken) {
    return { success: false, message: 'Missing auth token' };
  }

  const endpoint = `${API_BASE_URL}/user/push-token`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3000);
  try {
    const response = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify(pushToken ? { token: pushToken } : {}),
      signal: controller.signal,
    });
    return await response.json();
  } catch (error: any) {
    const message = error?.message || 'Failed to remove push token';
    logUserActivity('ERROR', `Push token removal failed: ${message}`);
    return { success: false, message };
  } finally {
    clearTimeout(timer);
  }
};
