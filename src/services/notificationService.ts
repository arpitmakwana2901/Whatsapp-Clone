// src/services/notificationService.ts
// Handles Expo Push Notification permissions, token retrieval, and tap routing.

import { AppState, Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import {
  AndroidImportance,
  AndroidNotificationVisibility,
} from 'expo-notifications';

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
let syncedAuthToken: string | null = null;
let isHandlerConfigured = false;
let isAndroidChannelConfigured = false;
let lastHandledNotificationId: string | null = null;
const recentlyNotifiedMessageIds = new Set<string>();

export const hasSyncedPushTokenForSession = (authToken?: string | null): boolean =>
  Boolean(cachedPushToken && authToken && syncedAuthToken === authToken);

export const markPushTokenSyncedForSession = (authToken: string | null) => {
  syncedAuthToken = authToken;
};

const getProjectId = (): string | undefined =>
  Constants?.expoConfig?.extra?.eas?.projectId ?? Constants?.easConfig?.projectId;

/**
 * Ensure the default high-importance Android notification channel exists.
 */
export const ensureAndroidNotificationChannel = async () => {
  if (Platform.OS !== 'android' || isAndroidChannelConfigured) return;

  try {
    const channel = await Notifications.setNotificationChannelAsync('default', {
      name: 'Messages',
      importance: AndroidImportance.MAX,
      enableVibrate: true,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#00D4AA',
      showBadge: true,
      lockscreenVisibility: AndroidNotificationVisibility.PUBLIC,
      bypassDnd: false,
    });
    const verified = await Notifications.getNotificationChannelAsync('default').catch(() => channel);
    isAndroidChannelConfigured = true;
    logUserActivity('SYSTEM', 'Android notification channel "default" configured', {
      importance: verified?.importance ?? channel?.importance ?? null,
      sound: verified?.sound ?? null,
      lockscreenVisibility: verified?.lockscreenVisibility ?? null,
    });
  } catch (error: any) {
    console.warn('[NOTIFICATIONS] Failed to configure Android channel:', error?.message || error);
    logUserActivity('ERROR', 'Failed to configure Android notification channel', {
      error: error?.message || String(error),
    });
  }
};

/**
 * Configure how incoming notifications behave while the app is foregrounded.
 */
export const configureForegroundNotifications = () => {
  if (Platform.OS === 'web' || isHandlerConfigured) return;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const enabled = useUserStore.getState().notificationsEnabled;
      const data = notification.request?.content?.data as Record<string, unknown> | undefined;
      logUserActivity('SYSTEM', 'Notification handler invoked', {
        appState: AppState.currentState,
        notificationId: notification.request?.identifier || null,
        title: notification.request?.content?.title || null,
        type: typeof data?.type === 'string' ? data.type : null,
        messageId: typeof data?.messageId === 'string' ? data.messageId : null,
        triggerType: (notification.request?.trigger as { type?: string } | null)?.type || 'push_or_immediate',
        willDisplay: enabled,
      });
      return {
        shouldShowBanner: enabled,
        shouldShowList: enabled,
        shouldPlaySound: enabled,
        shouldSetBadge: enabled,
      };
    },
    handleSuccess: (notificationId) => {
      logUserActivity('SYSTEM', 'Notification presentation handled cleanly', {
        appState: AppState.currentState,
        notificationId,
      });
    },
    handleError: (notificationId, error) => {
      logUserActivity('ERROR', 'Notification handler error', {
        appState: AppState.currentState,
        notificationId,
        error: error?.message || String(error),
      });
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
    logUserActivity('SYSTEM', 'Push token skipped: physical device required', {
      platform: Platform.OS,
    });
    return null;
  }

  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    logUserActivity('SYSTEM', 'Checked notification permission status', {
      platform: Platform.OS,
      existingStatus,
      appState: AppState.currentState,
    });

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: true,
          allowSound: true,
        },
      });
      finalStatus = status;
      logUserActivity('SYSTEM', 'Requested notification permission', {
        platform: Platform.OS,
        finalStatus,
      });
    }

    if (finalStatus !== 'granted') {
      logUserActivity('SYSTEM', 'Notification permission not granted', {
        platform: Platform.OS,
        finalStatus,
      });
      return null;
    }

    if (Platform.OS === 'android' && isRunningInExpoGo()) {
      const msg =
        'Android remote push notifications are not supported in Expo Go (SDK 53+). Use a development/preview build for background & killed-app push notifications.';
      console.warn(`[NOTIFICATIONS] ${msg}`);
      logUserActivity('SYSTEM', msg);
      return null;
    }

    const projectId = getProjectId();

    if (!projectId) {
      logUserActivity('ERROR', 'EAS projectId missing in app config; cannot fetch push token');
      return null;
    }

    let nativeDeviceToken: Notifications.DevicePushToken | undefined;
    try {
      nativeDeviceToken = await Notifications.getDevicePushTokenAsync();
      logUserActivity('SYSTEM', 'Native device push token obtained', {
        platform: Platform.OS,
        type: nativeDeviceToken?.type || null,
        hasData: Boolean(nativeDeviceToken?.data),
      });
    } catch (nativeErr: any) {
      logUserActivity('ERROR', 'Failed to obtain native FCM/APNs device push token', {
        platform: Platform.OS,
        error: nativeErr?.message || String(nativeErr),
      });
    }

    const tokenResult = await Notifications.getExpoPushTokenAsync({
      projectId,
      ...(nativeDeviceToken ? { devicePushToken: nativeDeviceToken } : {}),
    });
    cachedPushToken = tokenResult.data;
    logUserActivity('SYSTEM', 'Expo push token obtained', {
      platform: Platform.OS,
      projectId,
      tokenPreview: `${tokenResult.data.slice(0, 28)}...`,
    });
    return tokenResult.data;
  } catch (error: any) {
    const message = error?.message || String(error);
    console.warn('[NOTIFICATIONS] Failed to obtain Expo push token:', message);
    logUserActivity('ERROR', 'Failed to obtain Expo push token', {
      platform: Platform.OS,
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
  if (!notificationsEnabled) {
    logUserActivity('SYSTEM', '[FOREGROUND] Notification skipped: disabled in user preferences', {
      senderId: message.senderId,
    });
    return;
  }

  if (useChatStore.getState().mutedIds.includes(message.senderId)) {
    logUserActivity('SYSTEM', '[FOREGROUND] Notification skipped: sender chat is muted', {
      senderId: message.senderId,
    });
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
    if (status !== 'granted') {
      logUserActivity('SYSTEM', '[FOREGROUND] Notification skipped: OS permission not granted', {
        status,
        senderId: message.senderId,
      });
      return;
    }

    const senderName = message.senderName || 'New Message';
    const previewBody = getMessagePreviewLabel(message) || 'Sent you a message';

    const scheduledId = await Notifications.scheduleNotificationAsync({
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
    logUserActivity('SYSTEM', '[FOREGROUND] Scheduled local chat notification', {
      scheduledId,
      messageId: msgId || null,
      senderId: message.senderId,
      senderName,
      appState: AppState.currentState,
    });
  } catch (error: any) {
    console.warn(
      '[NOTIFICATIONS] Failed to schedule foreground notification:',
      error?.message || error,
    );
    logUserActivity('ERROR', '[FOREGROUND] Failed to schedule local notification', {
      error: error?.message || String(error),
    });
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

  const parsed: NotificationIncomingCallParams = {
    callId: data.callId,
    roomName: typeof data.roomName === 'string' ? data.roomName : '',
    callType: data.callType === 'video' ? 'video' : 'voice',
    callerId: typeof data.callerId === 'string' ? data.callerId : '',
    callerName: typeof data.callerName === 'string' && data.callerName ? data.callerName : 'Unknown Caller',
    callerAvatar: typeof data.callerAvatar === 'string' ? data.callerAvatar : '',
    callerHandle: typeof data.callerHandle === 'string' ? data.callerHandle : '',
  };
  logUserActivity('CALL', 'Extracted incoming_call from notification tap', {
    notificationId: notificationId || null,
    ...parsed,
  });
  return parsed;
};

export type NotificationResponseSource =
  | 'killed_cold_start'
  | 'killed_cold_start_hook'
  | 'background_or_foreground_tap';

/**
 * Handle a single notification response safely with deduplication & state logging.
 */
export const handleNotificationResponse = (
  response: Notifications.NotificationResponse | null | undefined,
  source: NotificationResponseSource,
  onOpenChat: (params: NotificationChatParams) => void,
  onOpenIncomingCall?: (params: NotificationIncomingCallParams) => void,
) => {
  if (!response) return;

  const notificationId = response.notification?.request?.identifier || null;
  const data = response.notification?.request?.content?.data as
    | Record<string, unknown>
    | undefined;

  if (notificationId && notificationId === lastHandledNotificationId) {
    return;
  }

  logUserActivity('SYSTEM', `Notification response received (${source})`, {
    source,
    appState: AppState.currentState,
    notificationId,
    actionIdentifier: response.actionIdentifier,
    dataType: typeof data?.type === 'string' ? data.type : null,
    userId: typeof data?.userId === 'string' ? data.userId : null,
    callId: typeof data?.callId === 'string' ? data.callId : null,
  });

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

/**
 * Listen for incoming notification reception across app states and native push token rotations.
 */
export const subscribeToNotificationLifecycleLogs = (
  onTokenRefresh?: (newExpoPushToken: string) => void,
): (() => void) => {
  if (Platform.OS === 'web') {
    return () => {};
  }

  const receivedSub = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request?.content?.data as Record<string, unknown> | undefined;
    const trigger = notification.request?.trigger as { type?: string } | null;
    logUserActivity('SYSTEM', `Notification received in "${AppState.currentState}" state`, {
      appState: AppState.currentState,
      notificationId: notification.request?.identifier || null,
      triggerType: trigger?.type || 'unknown',
      title: notification.request?.content?.title || null,
      body: notification.request?.content?.body || null,
      dataType: typeof data?.type === 'string' ? data.type : null,
      messageId: typeof data?.messageId === 'string' ? data.messageId : null,
      callId: typeof data?.callId === 'string' ? data.callId : null,
    });
  });

  const tokenSub = Notifications.addPushTokenListener(async (deviceToken) => {
    logUserActivity('SYSTEM', 'Native push token rotated; refreshing Expo push token', {
      type: deviceToken?.type || null,
      platform: Platform.OS,
    });
    try {
      const projectId = getProjectId();
      if (!projectId) return;
      const tokenResult = await Notifications.getExpoPushTokenAsync({
        projectId,
        devicePushToken: deviceToken,
      });
      cachedPushToken = tokenResult.data;
      syncedAuthToken = null;
      logUserActivity('SYSTEM', 'Refreshed Expo push token after rotation', {
        tokenPreview: `${tokenResult.data.slice(0, 28)}...`,
      });
      onTokenRefresh?.(tokenResult.data);
    } catch (err: any) {
      logUserActivity('ERROR', 'Failed to refresh Expo push token on rotation', {
        error: err?.message || String(err),
      });
    }
  });

  return () => {
    receivedSub.remove();
    tokenSub.remove();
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

  const initialResponse = Notifications.getLastNotificationResponse();
  if (initialResponse) {
    handleNotificationResponse(
      initialResponse,
      'killed_cold_start',
      onOpenChat,
      onOpenIncomingCall,
    );
  }

  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    handleNotificationResponse(
      response,
      'background_or_foreground_tap',
      onOpenChat,
      onOpenIncomingCall,
    );
  });

  return () => {
    subscription.remove();
  };
};
