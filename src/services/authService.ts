// src/services/authService.ts
// Handles API calls to Express backend using fetch() with detailed activity and error logging.

import { API_BASE_URL } from '@/constants/api';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

// Standard response interface matching Express backend responses
export interface AuthResponse {
  success: boolean;
  message: string;
  token?: string;
  user?: {
    id?: string;
    name: string;
    email: string;
  };
}

// 1. Register a new user
export const registerUser = async (
  name: string,
  email: string,
  password: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/user/registration`;
  const sanitizedEmail = email.trim().toLowerCase();
  const trimmedName = name.trim();

  logUserActivity('API', 'Initiating registration API request', {
    url: endpoint,
    method: 'POST',
    user: { name: trimmedName, email: sanitizedEmail },
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: trimmedName,
        email: sanitizedEmail,
        password,
      }),
    });

    logUserActivity('API', `Registration HTTP response received`, {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
    });

    let data: AuthResponse;
    try {
      data = await response.json();
    } catch (parseError: any) {
      const parseErrorMessage = `Failed to parse backend JSON response (${parseError.message})`;
      logAuthError('SIGNUP', parseErrorMessage, {
        status: response.status,
        url: endpoint,
      });
      return {
        success: false,
        message: parseErrorMessage,
      };
    }

    if (response.ok && data.success) {
      logAuthSuccess('SIGNUP', `Registration succeeded for ${sanitizedEmail}`, {
        user: data.user,
        message: data.message,
      });
    } else {
      logAuthError('SIGNUP', data.message || `Server responded with HTTP ${response.status}`, {
        status: response.status,
        response: data,
        url: endpoint,
      });
    }

    return data;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown network error';
    logAuthError('SIGNUP', `Network connection failure: ${errorMessage}`, {
      url: endpoint,
      errorName: error?.name,
      errorMessage,
      hint: `Check if your backend is running on ${API_BASE_URL} and your device/emulator has network access.`,
    });

    return {
      success: false,
      message: `Network error: ${errorMessage}. Please check if the backend server is reachable at ${API_BASE_URL}`,
    };
  }
};

// 2. Login an existing user
export const loginUser = async (
  email: string,
  password: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/user/login`;
  const sanitizedEmail = email.trim().toLowerCase();

  logUserActivity('API', 'Initiating login API request', {
    url: endpoint,
    method: 'POST',
    email: sanitizedEmail,
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: sanitizedEmail,
        password,
      }),
    });

    logUserActivity('API', `Login HTTP response received`, {
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
    });

    let data: AuthResponse;
    try {
      data = await response.json();
    } catch (parseError: any) {
      const parseErrorMessage = `Failed to parse backend JSON response (${parseError.message})`;
      logAuthError('LOGIN', parseErrorMessage, {
        status: response.status,
        url: endpoint,
      });
      return {
        success: false,
        message: parseErrorMessage,
      };
    }

    if (response.ok && data.success) {
      logAuthSuccess('LOGIN', `Login succeeded for ${sanitizedEmail}`, {
        user: data.user,
        hasToken: !!data.token,
      });
    } else {
      logAuthError('LOGIN', data.message || `Server responded with HTTP ${response.status}`, {
        status: response.status,
        response: data,
        url: endpoint,
      });
    }

    return data;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown network error';
    logAuthError('LOGIN', `Network connection failure: ${errorMessage}`, {
      url: endpoint,
      errorName: error?.name,
      errorMessage,
      hint: `Check if your backend is running on ${API_BASE_URL} and your device/emulator has network access.`,
    });

    return {
      success: false,
      message: `Network error: ${errorMessage}. Please check if the backend server is reachable at ${API_BASE_URL}`,
    };
  }
};
