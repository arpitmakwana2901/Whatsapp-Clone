// src/services/messageService.ts
// Handles API calls to fetch chat history from the Express backend with activity logging

import { Platform } from 'react-native';
import { API_BASE_URL } from '@/constants/api';
import { ChatMessage } from '@/services/socketService';
import { logUserActivity } from '@/utils/activityLogger';

export interface UploadedMediaData {
  mediaUrl: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
}

export interface UploadMediaResponse {
  success: boolean;
  message: string;
  data?: UploadedMediaData;
}

export const resolveMediaUrl = (mediaUrl?: string | null): string | null => {
  if (!mediaUrl) return null;
  if (
    mediaUrl.startsWith('http://') ||
    mediaUrl.startsWith('https://') ||
    mediaUrl.startsWith('file://') ||
    mediaUrl.startsWith('blob:') ||
    mediaUrl.startsWith('data:')
  ) {
    return mediaUrl;
  }
  const base = API_BASE_URL || '';
  return `${base}${mediaUrl.startsWith('/') ? '' : '/'}${mediaUrl}`;
};

export const formatFileSize = (bytes?: number | null): string => {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 10 || idx === 0 ? Math.round(value) : value.toFixed(1)} ${units[idx]}`;
};

export const getMessagePreviewLabel = (msg: Partial<ChatMessage>): string => {
  if (msg.isDeletedForEveryone) return '🚫 This message was deleted';
  const type = msg.messageType || 'text';
  const caption = msg.text?.trim();
  if (type === 'image') return caption ? `📷 ${caption}` : '📷 Photo';
  if (type === 'audio') return '🎤 Voice message';
  if (type === 'file') return msg.fileName ? `📄 ${msg.fileName}` : '📄 Document';
  return caption || '';
};

export interface ChatHistoryResponse {
  success: boolean;
  message: string;
  count?: number;
  data?: ChatMessage[];
}

export interface ConversationSummary {
  contactId: string;
  lastMessageId?: string;
  unreadCount: number;
  lastMessage: string;
  lastMessageAt: string | null;
  lastMessageStatus?: 'sent' | 'delivered' | 'seen';
  isOutgoing?: boolean;
}

export interface ConversationsSummaryResponse {
  success: boolean;
  message?: string;
  data?: ConversationSummary[];
}

/**
 * Fetch chat history between the authenticated user and a specific contact from MongoDB.
 * @param contactId The MongoDB _id of the contact
 * @param token The JWT authorization token of the logged-in user
 */
export const fetchChatHistory = async (
  contactId: string,
  token?: string | null
): Promise<ChatHistoryResponse> => {
  const endpoint = `${API_BASE_URL}/messages/${contactId}`;

  logUserActivity('API', `Fetching chat history for contact (${contactId})`, {
    url: endpoint,
    hasAuthToken: Boolean(token),
  });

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

    logUserActivity('API', `Chat history HTTP response status: ${response.status}`);

    const result: ChatHistoryResponse = await response.json();

    if (response.ok && result.success) {
      logUserActivity('API', `Successfully loaded ${result.data?.length || 0} history messages`, {
        contactId,
        count: result.data?.length || 0,
      });
    } else {
      logUserActivity('ERROR', `Failed to load chat history: ${result.message}`, {
        status: response.status,
        contactId,
      });
    }

    return result;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown network error';
    logUserActivity('ERROR', `Network error while fetching chat history: ${errorMessage}`, {
      url: endpoint,
      contactId,
    });

    return {
      success: false,
      message: 'Failed to connect to backend server. Please check your network connection.',
      data: [],
    };
  }
};

/**
 * Fetch conversations summary including unread message counts and latest message snippets.
 * @param token The JWT authorization token of the logged-in user
 */
export const fetchConversationsSummary = async (
  token?: string | null
): Promise<ConversationsSummaryResponse> => {
  const endpoint = `${API_BASE_URL}/messages/conversations`;

  logUserActivity('API', 'Fetching conversations summary (unread counts and last messages)', {
    url: endpoint,
    hasAuthToken: Boolean(token),
  });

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

    const result: ConversationsSummaryResponse = await response.json();
    return result;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown network error';
    logUserActivity('ERROR', `Error fetching conversations summary: ${errorMessage}`);
    return {
      success: false,
      message: errorMessage,
      data: [],
    };
  }
};

const uploadFormData = (
  endpoint: string,
  formData: FormData,
  token?: string | null
): Promise<UploadMediaResponse> => {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint);

    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }
    xhr.setRequestHeader('Accept', 'application/json');

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText) as UploadMediaResponse;
        if (xhr.status >= 200 && xhr.status < 300 && parsed.success) {
          resolve(parsed);
        } else {
          resolve({
            success: false,
            message: parsed?.message || `Upload failed (HTTP ${xhr.status})`,
          });
        }
      } catch {
        resolve({
          success: false,
          message: `Upload failed (HTTP ${xhr.status}): invalid server response`,
        });
      }
    };

    xhr.onerror = () => {
      resolve({
        success: false,
        message: 'Network error while uploading file. Check server connection.',
      });
    };

    xhr.ontimeout = () => {
      resolve({
        success: false,
        message: 'Upload timed out. Please try again.',
      });
    };

    xhr.timeout = 60000;
    xhr.send(formData);
  });
};

/**
 * Upload an image, document/file, or voice note recording to the Express backend.
 * Uses XMLHttpRequest on native because Expo SDK 58's global fetch (expo/fetch)
 * rejects React Native { uri, name, type } FormData entries.
 */
export const uploadMediaFile = async (
  file: {
    uri: string;
    name: string;
    mimeType: string;
    webFile?: any;
  },
  token?: string | null
): Promise<UploadMediaResponse> => {
  const endpoint = `${API_BASE_URL}/messages/upload`;
  const safeMimeType =
    file.mimeType && file.mimeType.includes('/')
      ? file.mimeType
      : 'application/octet-stream';
  const safeUri =
    Platform.OS !== 'web' && file.uri.startsWith('/')
      ? `file://${file.uri}`
      : file.uri;

  logUserActivity('API', `Uploading media file: ${file.name}`, {
    endpoint,
    uri: safeUri,
    mimeType: safeMimeType,
    platform: Platform.OS,
  });

  try {
    const formData = new FormData();

    if (Platform.OS === 'web') {
      if (file.webFile) {
        formData.append('file', file.webFile, file.name);
      } else {
        const blobRes = await fetch(safeUri);
        const blob = await blobRes.blob();
        formData.append('file', blob, file.name);
      }
    } else {
      formData.append('file', {
        uri: safeUri,
        name: file.name,
        type: safeMimeType,
      } as any);
    }

    const result = await uploadFormData(endpoint, formData, token);

    if (result.success) {
      logUserActivity('API', `Uploaded media file successfully: ${result.data?.mediaUrl}`);
    } else {
      logUserActivity('ERROR', `Media upload failed: ${result.message}`, {
        endpoint,
        fileName: file.name,
      });
    }
    return result;
  } catch (error: any) {
    const errorMessage = error?.message || 'Unknown upload error';
    logUserActivity('ERROR', `Network error during media upload: ${errorMessage}`, {
      endpoint,
      fileName: file.name,
    });
    return {
      success: false,
      message: errorMessage,
    };
  }
};

export interface BulkChatActionResponse {
  success: boolean;
  message: string;
  modifiedCount?: number;
}

/**
 * Mark all unread incoming messages across all chats as seen.
 */
export const markAllChatsRead = async (
  token?: string | null
): Promise<BulkChatActionResponse> => {
  if (!token) {
    return { success: false, message: 'Authentication token is missing' };
  }

  const endpoint = `${API_BASE_URL}/messages/read-all`;
  logUserActivity('API', 'Marking all chats as read', { endpoint });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    const data: BulkChatActionResponse = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to mark all chats as read',
    };
  }
};

/**
 * Delete selected (or all) conversations for the current user on the backend.
 */
export const deleteSelectedChats = async (
  contactIds: string[],
  token?: string | null,
  deleteAll = false
): Promise<BulkChatActionResponse> => {
  if (!token) {
    return { success: false, message: 'Authentication token is missing' };
  }

  const endpoint = `${API_BASE_URL}/messages/delete-chats`;
  logUserActivity('API', 'Deleting selected chats on backend', {
    endpoint,
    count: contactIds.length,
    deleteAll,
  });

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ contactIds, deleteAll }),
    });
    const data: BulkChatActionResponse = await response.json();
    return data;
  } catch (error: any) {
    return {
      success: false,
      message: error?.message || 'Failed to delete chats',
    };
  }
};
