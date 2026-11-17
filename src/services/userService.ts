// src/services/userService.ts
// Handles API calls to fetch registered users from the Express backend with activity logging

import { API_BASE_URL } from '@/constants/api';
import { logUserActivity } from '@/utils/activityLogger';

// Interface representing a single user item returned by GET /user
export interface UserItem {
  _id: string;
  name: string;
  fullName?: string;
  userId?: string;
  email: string;
}

// Interface for backend response structure: { success, message, data }
export interface GetUsersResponse {
  success: boolean;
  message: string;
  data?: UserItem[];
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
