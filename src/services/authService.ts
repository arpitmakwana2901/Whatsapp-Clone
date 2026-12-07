// src/services/authService.ts
// Handles authentication API calls to Express backend with activity and error logging.

import { API_BASE_URL } from '@/constants/api';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

// Standard response interface matching Express backend responses
export interface AuthUser {
  id?: string;
  _id?: string;
  fullName: string;
  name?: string;
  userId: string;
  email: string;
  mobileNumber?: string | null;
  isEmailVerified?: boolean;
  avatarUrl?: string | null;
  about?: string;
  showLastSeen?: boolean;
  showReadReceipts?: boolean;
  notificationsEnabled?: boolean;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  token?: string;
  user?: AuthUser;
  email?: string;
  userId?: string;
  mobileNumber?: string;
  isEmailVerified?: boolean;
  retryAfter?: number;
}

// 0. Check User ID (Username) availability
export const checkUserIdAvailability = async (
  userId: string
): Promise<{ success: boolean; available: boolean; message: string }> => {
  const endpoint = `${API_BASE_URL}/auth/check-user-id`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userId: userId.trim().toLowerCase() }),
    });

    const data = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      available: false,
      message: error?.message || 'Failed to check User ID availability',
    };
  }
};

// 1. Register a new user and initiate email OTP
export const registerUser = async (
  fullName: string,
  userId: string,
  email: string,
  mobileNumber: string,
  password: string,
  confirmPassword?: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/auth/register`;
  const sanitizedEmail = email.trim().toLowerCase();
  const trimmedFullName = fullName.trim();
  const trimmedUserId = userId.trim().toLowerCase();
  const trimmedMobileNumber = mobileNumber.trim().replace(/[\s\-().]/g, '');

  logUserActivity('API', 'Initiating registration API request', {
    url: endpoint,
    method: 'POST',
    user: {
      fullName: trimmedFullName,
      userId: trimmedUserId,
      email: sanitizedEmail,
      mobileNumber: trimmedMobileNumber,
    },
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fullName: trimmedFullName,
        userId: trimmedUserId,
        email: sanitizedEmail,
        mobileNumber: trimmedMobileNumber,
        password,
        confirmPassword: confirmPassword || password,
      }),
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
        userId: trimmedUserId,
        email: sanitizedEmail,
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
      hint: `Check if your backend is running on ${API_BASE_URL}`,
    });

    return {
      success: false,
      message: `Network error: ${errorMessage}. Please check if the backend server is reachable at ${API_BASE_URL}`,
    };
  }
};

// 2. Verify email with 6-digit OTP
export const verifyEmailOtp = async (
  email: string,
  otp: string,
  userId?: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/auth/verify-email`;
  const sanitizedEmail = email.trim().toLowerCase();
  const cleanOtp = otp.trim();

  logUserActivity('API', 'Submitting email OTP verification', {
    url: endpoint,
    email: sanitizedEmail,
    userId,
    otpLength: cleanOtp.length,
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: sanitizedEmail,
        userId: userId ? userId.trim().toLowerCase() : undefined,
        otp: cleanOtp,
      }),
    });

    let data: AuthResponse;
    try {
      data = await response.json();
    } catch (parseError: any) {
      const parseErrorMessage = `Failed to parse backend response (${parseError.message})`;
      return {
        success: false,
        message: parseErrorMessage,
      };
    }

    if (response.ok && data.success) {
      logAuthSuccess('VERIFY_EMAIL', `Email verified successfully for ${sanitizedEmail}`);
    } else {
      logAuthError('VERIFY_EMAIL', data.message || `HTTP ${response.status}`);
    }

    return data;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown network error';
    return {
      success: false,
      message: `Network error: ${errorMessage}. Please check your connection.`,
    };
  }
};

// 3. Resend verification OTP
export const resendVerificationOtp = async (
  email: string,
  userId?: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/auth/resend-otp`;
  const sanitizedEmail = email.trim().toLowerCase();

  logUserActivity('API', 'Requesting OTP resend', { email: sanitizedEmail, userId });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: sanitizedEmail,
        userId: userId ? userId.trim().toLowerCase() : undefined,
      }),
    });

    let data: AuthResponse;
    try {
      data = await response.json();
    } catch (parseError: any) {
      return {
        success: false,
        message: `Failed to parse backend response (${parseError.message})`,
      };
    }

    return data;
  } catch (error: any) {
    return {
      success: false,
      message: `Network error: ${error?.message || 'Unable to reach backend'}`,
    };
  }
};

// 4. Login using User ID or Mobile Number and Password
export const loginUser = async (
  identifier: string,
  password: string
): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/auth/login`;
  const sanitizedIdentifier = identifier.trim();

  logUserActivity('API', 'Initiating login API request', {
    url: endpoint,
    method: 'POST',
    identifier: sanitizedIdentifier,
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        identifier: sanitizedIdentifier,
        userId: sanitizedIdentifier,
        password,
      }),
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
      logAuthSuccess('LOGIN', `Login succeeded for ${sanitizedIdentifier}`, {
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
      hint: `Check if your backend is running on ${API_BASE_URL}`,
    });

    return {
      success: false,
      message: `Network error: ${errorMessage}. Please check if the backend server is reachable at ${API_BASE_URL}`,
    };
  }
};

// 5. Fetch current authenticated user
export const fetchCurrentUser = async (token: string): Promise<AuthResponse> => {
  const endpoint = `${API_BASE_URL}/auth/me`;

  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });

    const data: AuthResponse = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Network error fetching user details',
    };
  }
};
