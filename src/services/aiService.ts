// src/services/aiService.ts
// Handles API calls for the dedicated Gemini AI Assistant chat

import { API_BASE_URL } from '@/constants/api';
import { logUserActivity } from '@/utils/activityLogger';

export type AiRole = 'user' | 'model';

export interface AiChatMessage {
  _id: string;
  role: AiRole;
  text: string;
  model?: string;
  isError?: boolean;
  createdAt: string;
  isPending?: boolean;
}

export interface AiHistoryResponse {
  success: boolean;
  message?: string;
  configured?: boolean;
  model?: string;
  data?: AiChatMessage[];
}

export interface AiSendResponse {
  success: boolean;
  message?: string;
  data?: {
    userMessage: AiChatMessage;
    assistantMessage: AiChatMessage;
  };
}

export interface AiClearResponse {
  success: boolean;
  message?: string;
  deletedCount?: number;
}

const buildHeaders = (token?: string | null): Record<string, string> => {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

/**
 * Fetch persisted Gemini AI conversation history for the signed-in user.
 */
export const fetchAiChatHistory = async (
  token?: string | null,
): Promise<AiHistoryResponse> => {
  const endpoint = `${API_BASE_URL}/ai/history`;
  try {
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: buildHeaders(token),
    });
    const result: AiHistoryResponse = await response.json();
    if (!response.ok || !result.success) {
      logUserActivity('ERROR', `Failed to load AI history: ${result.message || response.status}`);
    }
    return result;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unable to reach server.';
    logUserActivity('ERROR', `Network error loading AI history: ${errorMessage}`);
    return {
      success: false,
      message: 'Failed to connect to backend server. Check your network and server URL.',
      data: [],
    };
  }
};

/**
 * Send a prompt to Gemini AI via the backend and return saved user + model messages.
 */
export const sendAiPrompt = async (
  prompt: string,
  token?: string | null,
): Promise<AiSendResponse> => {
  const endpoint = `${API_BASE_URL}/ai/chat`;
  logUserActivity('API', 'Sending prompt to Gemini AI assistant', {
    length: prompt.length,
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(token),
      body: JSON.stringify({ prompt }),
    });
    const result: AiSendResponse = await response.json();
    if (!response.ok || !result.success) {
      logUserActivity('ERROR', `Gemini AI error: ${result.message || response.status}`);
    }
    return result;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unable to reach server.';
    logUserActivity('ERROR', `Network error sending Gemini prompt: ${errorMessage}`);
    return {
      success: false,
      message: 'Failed to connect to backend server. Please check your connection.',
    };
  }
};

/**
 * Regenerate the latest Gemini AI reply using the existing conversation context.
 */
export const regenerateLastAiResponse = async (
  token?: string | null,
): Promise<AiSendResponse> => {
  const endpoint = `${API_BASE_URL}/ai/regenerate`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: buildHeaders(token),
    });
    return (await response.json()) as AiSendResponse;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to regenerate response.',
    };
  }
};

/**
 * Clear all Gemini AI messages for the current user.
 */
export const clearAiChatHistory = async (
  token?: string | null,
): Promise<AiClearResponse> => {
  const endpoint = `${API_BASE_URL}/ai/history`;
  try {
    const response = await fetch(endpoint, {
      method: 'DELETE',
      headers: buildHeaders(token),
    });
    return (await response.json()) as AiClearResponse;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to clear AI history.',
    };
  }
};
