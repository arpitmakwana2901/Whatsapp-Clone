// src/app/_layout.tsx
// Root Layout for WhatsApp Clone with Authentication Guard & Chat Navigation

import React, { useEffect } from 'react';
import { DarkTheme, DefaultTheme, ThemeProvider, Slot, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import AppTabs from '@/components/app-tabs';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { logUserActivity } from '@/utils/activityLogger';

SplashScreen.preventAutoHideAsync();

function RootNavigation() {
  const { token, isLoading, user } = useAuth();
  const pathname = usePathname();

  // Log all navigation changes so every screen transition is captured
  useEffect(() => {
    if (!isLoading) {
      logUserActivity('NAV', `Active route changed to "${pathname}"`, {
        pathname,
        authenticated: Boolean(token),
        activeUser: user?.email || 'Anonymous/Guest',
      });
    }
  }, [pathname, isLoading, token, user]);

  // If still checking saved token from storage, keep splash open
  if (isLoading) {
    return null;
  }

  // If not authenticated, render auth routes (Login/Register)
  if (!token) {
    return <Slot />;
  }

  // If navigating to individual chat screen, render without bottom tabs
  if (pathname.startsWith('/chat')) {
    return <Slot />;
  }

  // If authenticated and on main screens, render the 4 WhatsApp tabs
  return <AppTabs />;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <AuthProvider>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <AnimatedSplashOverlay />
        <RootNavigation />
      </ThemeProvider>
    </AuthProvider>
  );
}
