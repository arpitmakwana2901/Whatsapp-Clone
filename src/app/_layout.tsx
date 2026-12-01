// src/app/_layout.tsx
// Root Layout for TAVRA with Authentication Guard & Aurora Theme

import React, { useEffect } from 'react';
import {
  DarkTheme,
  DefaultTheme,
  Redirect,
  Slot,
  ThemeProvider,
  usePathname,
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
import { GlobalToast } from '@/components/ui/GlobalToast';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { useThemeStore } from '@/store/useThemeStore';
import { DarkAuroraColors, LightAuroraColors } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';

SplashScreen.preventAutoHideAsync();

const AUTH_ROUTES = ['/login', '/register', '/verify-email'];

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

  const isAuthRoute = AUTH_ROUTES.includes(pathname);

  // If not authenticated and not already on an auth screen, redirect cleanly to Login
  if (!token) {
    if (!isAuthRoute) {
      return <Redirect href={'/login' as any} />;
    }
    return <Slot />;
  }

  // If navigating to individual chat screen, render without bottom tabs
  if (pathname.startsWith('/chat')) {
    return <Slot />;
  }

  // If authenticated and on main screens, render the 4 Aurora tabs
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
          <GlobalToast />
        </ThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
