// src/services/notificationService.ts
// Handles Expo Push Notification permissions, token retrieval, and tap routing.

import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { getMessagePreviewLabel } from '@/services/messageService';
import { ChatMessage } from '@/services/socketService';
import { useChatStore } from '@/store/useChatStore';
import { useUserStore } from '@/store/useUserStore';
import { logUserActivity } from '@/utils/activityLogger';

export interface NotificationChatParams {
  userId: string;
  userName: string;
  userEmail: string;
  userAvatar: string;
  userAbout: string;
  userHandle: string;
}

export interface NotificationIncomingCallParams {
  callId: string;
  roomName: string;
  callType: 'voice' | 'video';
  callerId: string;
  callerName: string;
  callerAvatar: string;
  callerHandle: string;
}

let cachedPushToken: string | null = null;
let isHandlerConfigured = false;
let isAndroidChannelConfigured = false;
let lastHandledNotificationId: string | null = null;
const recentlyNotifiedMessageIds = new Set<string>();

/**
 * Ensure the default high-importance Android notification channel exists.
 */
export const ensureAndroidNotificationChannel = async () => {
  if (Platform.OS !== 'android' || isAndroidChannelConfigured) return;

  try {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Messages',
      importance: AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#00D4AA',
    });
    isAndroidChannelConfigured = true;
  } catch (error: any) {
    console.warn('[NOTIFICATIONS] Failed to configure Android channel:', error?.message || error);
  }
};

/**
 * Configure how incoming notifications behave while the app is foregrounded.
 */
export const configureForegroundNotifications = () => {
  if (Platform.OS === 'web' || isHandlerConfigured) return;

  Notifications.setNotificationHandler({
    handleNotification: async () => {
      const enabled = useUserStore.getState().notificationsEnabled;
      return {
        shouldShowBanner: enabled,
        shouldShowList: enabled,
        shouldPlaySound: enabled,
        shouldSetBadge: enabled,
      };
    },
  });

  isHandlerConfigured = true;
};

export const getCachedPushToken = (): string | null => cachedPushToken;

/**
 * Request notification permissions and fetch the device's Expo Push Token.
 */
export const registerForPushNotificationsAsync = async (): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return null;
  }

  configureForegroundNotifications();
  await ensureAndroidNotificationChannel();

  if (!Device.isDevice) {
    logUserActivity('SYSTEM', 'Push token skipped: physical device required');
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      logUserActivity('SYSTEM', 'Notification permission not granted');
      return null;
    }

    if (Platform.OS === 'android' && isRunningInExpoGo()) {
      const msg =
        'Android remote push notifications are not supported in Expo Go (SDK 53+). Use a development/preview build for background & killed-app push notifications.';
      console.warn(`[NOTIFICATIONS] ${msg}`);
      logUserActivity('SYSTEM', msg);
      return null;
    }

    const projectId =
      Constants?.expoConfig?.extra?.eas?.projectId ??
      Constants?.easConfig?.projectId;

    if (!projectId) {
      logUserActivity('ERROR', 'EAS projectId missing in app config; cannot fetch push token');
      return null;
    }

    const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId });
    cachedPushToken = tokenResult.data;
    logUserActivity('SYSTEM', 'Expo push token obtained', {
      tokenPreview: `${tokenResult.data.slice(0, 24)}...`,
    });
    return tokenResult.data;
  } catch (error: any) {
    const message = error?.message || String(error);
    console.warn('[NOTIFICATIONS] Failed to obtain Expo push token:', message);
    logUserActivity('ERROR', 'Failed to obtain Expo push token', {
      error: message,
    });
    return null;
  }
};

/**
 * Present an immediate local notification for an incoming socket message while the app is foregrounded.
 */
export const presentForegroundMessageNotification = async (
  message: ChatMessage,
): Promise<void> => {
  if (Platform.OS === 'web') return;

  const notificationsEnabled = useUserStore.getState().notificationsEnabled;
  if (!notificationsEnabled) return;

  if (useChatStore.getState().mutedIds.includes(message.senderId)) {
    return;
  }

  const msgId = message._id || message.id;
  if (msgId) {
    if (recentlyNotifiedMessageIds.has(msgId)) return;
    recentlyNotifiedMessageIds.add(msgId);
    if (recentlyNotifiedMessageIds.size > 100) {
      const oldest = recentlyNotifiedMessageIds.values().next().value;
      if (oldest) recentlyNotifiedMessageIds.delete(oldest);
    }
  }

  configureForegroundNotifications();
  await ensureAndroidNotificationChannel();

  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') return;

    const senderName = message.senderName || 'New Message';
    const previewBody = getMessagePreviewLabel(message) || 'Sent you a message';

    await Notifications.scheduleNotificationAsync({
      content: {
        title: senderName,
        body: previewBody,
        sound: Platform.OS === 'android' ? true : 'default',
        data: {
          type: 'chat_message',
          messageId: msgId || '',
          userId: message.senderId,
          userName: senderName,
          userEmail: message.senderEmail || '',
          userAvatar: message.senderAvatar || '',
          userAbout: message.senderAbout || '',
          userHandle: message.senderHandle || '',
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: 'default' } : null,
    });
  } catch (error: any) {
    console.warn(
      '[NOTIFICATIONS] Failed to schedule foreground notification:',
      error?.message || error,
    );
  }
};

/**
 * Extract chat navigation params when a user taps a message notification.
 */
export const extractChatParamsFromNotification = (
  response: Notifications.NotificationResponse | null | undefined,
): NotificationChatParams | null => {
  if (!response) return null;

  const notificationId = response.notification?.request?.identifier;
  if (notificationId && notificationId === lastHandledNotificationId) {
    return null;
  }

  const data = response.notification?.request?.content?.data as
    | Record<string, unknown>
    | undefined;

  if (!data || data.type !== 'chat_message' || typeof data.userId !== 'string' || !data.userId) {
    return null;
  }

  if (notificationId) {
    lastHandledNotificationId = notificationId;
  }

  return {
    userId: data.userId,
    userName: typeof data.userName === 'string' && data.userName ? data.userName : 'User',
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : '',
    userAvatar: typeof data.userAvatar === 'string' ? data.userAvatar : '',
    userAbout: typeof data.userAbout === 'string' ? data.userAbout : '',
    userHandle: typeof data.userHandle === 'string' ? data.userHandle : '',
  };
};

/**
 * Extract incoming call params when a user taps an incoming_call push notification.
 */
export const extractIncomingCallFromNotification = (
  response: Notifications.NotificationResponse | null | undefined,
): NotificationIncomingCallParams | null => {
  if (!response) return null;

  const notificationId = response.notification?.request?.identifier;
  if (notificationId && notificationId === lastHandledNotificationId) {
    return null;
  }

  const data = response.notification?.request?.content?.data as
    | Record<string, unknown>
    | undefined;

  if (!data || data.type !== 'incoming_call' || typeof data.callId !== 'string' || !data.callId) {
    return null;
  }

  if (notificationId) {
    lastHandledNotificationId = notificationId;
  }

  return {
    callId: data.callId,
    roomName: typeof data.roomName === 'string' ? data.roomName : '',
    callType: data.callType === 'video' ? 'video' : 'voice',
    callerId: typeof data.callerId === 'string' ? data.callerId : '',
    callerName: typeof data.callerName === 'string' && data.callerName ? data.callerName : 'Unknown Caller',
    callerAvatar: typeof data.callerAvatar === 'string' ? data.callerAvatar : '',
    callerHandle: typeof data.callerHandle === 'string' ? data.callerHandle : '',
  };
};

/**
 * Listen for notification taps (including cold-start launches) and invoke callback.
 */
export const subscribeToNotificationResponses = (
  onOpenChat: (params: NotificationChatParams) => void,
  onOpenIncomingCall?: (params: NotificationIncomingCallParams) => void,
): (() => void) => {
  if (Platform.OS === 'web') {
    return () => {};
  }

  configureForegroundNotifications();

  const dispatchResponse = (response: Notifications.NotificationResponse | null | undefined) => {
    const callParams = extractIncomingCallFromNotification(response);
    if (callParams) {
      onOpenIncomingCall?.(callParams);
      return;
    }

    const chatParams = extractChatParamsFromNotification(response);
    if (chatParams) {
      onOpenChat(chatParams);
    }
  };

  const initialResponse = Notifications.getLastNotificationResponse();
  dispatchResponse(initialResponse);

  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    dispatchResponse(response);
  });

  return () => {
    subscription.remove();
  };
};
