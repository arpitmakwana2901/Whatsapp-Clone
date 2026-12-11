// src/app/_layout.tsx
// Root Layout for TAVRA with Authentication Guard & Aurora Theme

import React, { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  DarkTheme,
  DefaultTheme,
  Redirect,
  Slot,
  ThemeProvider,
  usePathname,
  useRouter,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { CallManager } from '@/components/call/CallManager';
import { GlobalToast } from '@/components/ui/GlobalToast';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { requestCallToken } from '@/services/callService';
import {
  handleNotificationResponse,
  markPushTokenSyncedForSession,
  NotificationChatParams,
  NotificationIncomingCallParams,
  presentForegroundMessageNotification,
  subscribeToNotificationLifecycleLogs,
  subscribeToNotificationResponses,
} from '@/services/notificationService';
import { notifyMessageDelivered, onReceiveMessage } from '@/services/socketService';
import { registerPushToken } from '@/services/userService';
import { useCallStore } from '@/store/useCallStore';
import { useChatStore } from '@/store/useChatStore';
import { useThemeStore } from '@/store/useThemeStore';
import { DarkAuroraColors, LightAuroraColors } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

SplashScreen.preventAutoHideAsync();

const AUTH_ROUTES = ['/register', '/verify-otp', '/login', '/verify-email'];

function RootNavigation() {
  const { token, isLoading, user } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const lastNotificationResponse = Notifications.useLastNotificationResponse();

  const handleOpenChatFromNotification = useCallback(
    (chatParams: NotificationChatParams) => {
      logUserActivity('NAV', 'Opening /chat from notification tap', {
        userId: chatParams.userId,
        userName: chatParams.userName,
      });
      router.push({
        pathname: '/chat' as any,
        params: {
          userId: chatParams.userId,
          userName: chatParams.userName,
          userEmail: chatParams.userEmail,
          userAvatar: chatParams.userAvatar,
          userAbout: chatParams.userAbout,
          userHandle: chatParams.userHandle,
        },
      });
    },
    [router],
  );

  const handleOpenIncomingCallFromNotification = useCallback(
    async (callParams: NotificationIncomingCallParams) => {
      if (!token) return;
      logUserActivity('CALL', 'Handling incoming_call push notification tap', {
        callId: callParams.callId,
        roomName: callParams.roomName,
        callType: callParams.callType,
        callerId: callParams.callerId,
        callerName: callParams.callerName,
      });
      const res = await requestCallToken(callParams.callId, token);
      logUserActivity('CALL', 'Push notification tap requestCallToken result', {
        callId: callParams.callId,
        success: res.success,
        status: (res as { status?: string }).status || null,
        hasCallerId: Boolean(callParams.callerId),
        message: res.message || null,
      });
      if (res.success && callParams.callerId) {
        useCallStore.getState().applyIncomingCall({
          callId: callParams.callId,
          roomName: res.roomName || callParams.roomName,
          callType: callParams.callType,
          status: 'ringing',
          initiatedAt: new Date().toISOString(),
          caller: {
            id: callParams.callerId,
            fullName: callParams.callerName,
            name: callParams.callerName,
            userId: callParams.callerHandle,
            avatarUrl: callParams.callerAvatar || null,
          },
        });
      } else {
        logUserActivity('CALL', 'Push notification call fallback -> navigating to /calls', {
          callId: callParams.callId,
        });
        router.push('/calls' as any);
      }
    },
    [token, router],
  );

  // Listen for notification reception, push token rotation, and notification taps
  useEffect(() => {
    if (isLoading || !token) return;

    const unsubscribeLifecycle = subscribeToNotificationLifecycleLogs(async (newExpoToken) => {
      const res = await registerPushToken(newExpoToken, token);
      if (res.success) {
        markPushTokenSyncedForSession(token);
        logUserActivity('SYSTEM', 'Synced rotated Expo push token to backend');
      }
    });

    const unsubscribeResponses = subscribeToNotificationResponses(
      handleOpenChatFromNotification,
      handleOpenIncomingCallFromNotification,
    );

    return () => {
      unsubscribeLifecycle();
      unsubscribeResponses();
    };
  }, [
    isLoading,
    token,
    handleOpenChatFromNotification,
    handleOpenIncomingCallFromNotification,
  ]);

  // Capture cold-start notification response from killed state even if native resolves asynchronously
  useEffect(() => {
    if (isLoading || !token || !lastNotificationResponse) return;

    handleNotificationResponse(
      lastNotificationResponse,
      'killed_cold_start_hook',
      handleOpenChatFromNotification,
      handleOpenIncomingCallFromNotification,
    );
  }, [
    isLoading,
    token,
    lastNotificationResponse,
    handleOpenChatFromNotification,
    handleOpenIncomingCallFromNotification,
  ]);

  // Show a local foreground notification when a message arrives for a chat not currently open
  useEffect(() => {
    if (isLoading || !token) return;

    const currentUserId = user?.id || user?._id || '';
    const unsubscribe = onReceiveMessage((message) => {
      if (!message.senderId || message.senderId === currentUserId) {
        return;
      }

      const msgId = message._id || message.id;
      if (msgId && !msgId.startsWith('temp-')) {
        notifyMessageDelivered(msgId);
      }

      const activeChatUserId = useChatStore.getState().activeChatUserId;
      const isAppActive = AppState.currentState === 'active';
      if (isAppActive && activeChatUserId === message.senderId) {
        return;
      }

      presentForegroundMessageNotification(message).catch(() => {});
    });

    return unsubscribe;
  }, [isLoading, token, user?.id, user?._id]);

  // Log all navigation changes so every screen transition is captured
  useEffect(() => {
    if (!isLoading) {
      logUserActivity('NAV', `Active route changed to "${pathname}"`, {
        pathname,
        authenticated: Boolean(token),
        activeUser: user?.email || 'Anonymous/Guest',
      });
    }
  }, [pathname, isLoading, token, user?.email]);

  // If still checking saved token from storage, keep splash open
  if (isLoading) {
    return null;
  }

  const isAuthRoute = AUTH_ROUTES.includes(pathname);

  // If not authenticated and not already on an auth screen, redirect cleanly to Registration
  if (!token) {
    if (!isAuthRoute) {
      return <Redirect href={'/register' as any} />;
    }
    return <Slot />;
  }

  // If navigating to individual chat, profile, contacts, or communities screen, render without bottom tabs
  if (
    pathname.startsWith('/chat') ||
    pathname.startsWith('/ai-chat') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/contacts') ||
    pathname.startsWith('/communities')
  ) {
    return <Slot />;
  }

  // If authenticated and on main screens, render the 4 floating Liquid Glass tabs
  return <AppTabs />;
}

export default function RootLayout() {
  const mode = useThemeStore((state) => state.mode);
  const isDark = mode === 'dark';
  const activeColors = isDark ? DarkAuroraColors : LightAuroraColors;

  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const baseNavTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseNavTheme,
    colors: {
      ...baseNavTheme.colors,
      background: activeColors.bg.primary,
      card: activeColors.bg.secondary,
      text: activeColors.text.primary,
      border: activeColors.border.subtle,
      primary: activeColors.accent.primary,
    },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <ThemeProvider value={navTheme}>
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <AnimatedSplashOverlay isLoading={!fontsLoaded ? true : undefined} />
          <RootNavigation />
          <CallManager />
          <GlobalToast />
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
