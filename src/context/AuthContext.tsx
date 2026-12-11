// src/context/AuthContext.tsx
// React Context to manage authentication state across the app with activity logging

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { fetchCurrentUser } from '@/services/authService';
import { getToken, getUser, removeToken, saveToken, saveUser } from '@/services/storage';
import {
  connectSocket,
  disconnectSocket,
  onUserProfileUpdated,
  resetSocket,
} from '@/services/socketService';
import {
  getCachedPushToken,
  hasSyncedPushTokenForSession,
  markPushTokenSyncedForSession,
  registerForPushNotificationsAsync,
} from '@/services/notificationService';
import { registerPushToken, removePushToken } from '@/services/userService';
import { useChatStore } from '@/store/useChatStore';
import { useUserStore } from '@/store/useUserStore';
import { logUserActivity } from '@/utils/activityLogger';

export interface User {
  id?: string;
  _id?: string;
  name?: string;
  fullName: string;
  userId?: string;
  email?: string | null;
  mobileNumber?: string | null;
  isEmailVerified?: boolean;
  isMobileVerified?: boolean;
  avatarUrl?: string | null;
  about?: string;
  showLastSeen?: boolean;
  showReadReceipts?: boolean;
  notificationsEnabled?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, userData: User) => Promise<void>;
  logout: () => Promise<void>;
  updateUserInSession: (partial: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isLoading: true,
  login: async () => {},
  logout: async () => {},
  updateUserInSession: async () => {},
  refreshUser: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const syncPushTokenWithBackend = async (authToken: string) => {
    try {
      const expoPushToken = await registerForPushNotificationsAsync();
      if (!expoPushToken) {
        logUserActivity('SYSTEM', 'Skipped backend push token sync: no Expo push token obtained');
        return;
      }

      const res = await registerPushToken(expoPushToken, authToken);
      if (res.success) {
        markPushTokenSyncedForSession(authToken);
        logUserActivity('SYSTEM', 'Backend push token registered successfully', {
          tokenPreview: `${expoPushToken.slice(0, 28)}...`,
        });
      } else {
        markPushTokenSyncedForSession(null);
        console.warn('[NOTIFICATIONS] Backend push token registration failed:', res.message);
        logUserActivity('ERROR', 'Backend push token registration failed', {
          message: res.message,
        });
      }
    } catch (error: any) {
      markPushTokenSyncedForSession(null);
      console.warn('[NOTIFICATIONS] Push token sync error:', error?.message || error);
      logUserActivity('ERROR', 'Push token sync error', {
        error: error?.message || String(error),
      });
    }
  };

  // Check if user is already logged in on app startup
  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const savedToken = await getToken();
        const savedUser = await getUser();

        if (savedToken && savedUser) {
          logUserActivity('AUTH', 'Restored authenticated session from storage', {
            identifier: savedUser.mobileNumber || savedUser.email || savedUser.fullName,
            name: savedUser.name,
          });
          setToken(savedToken);
          setUser(savedUser);
          if (savedUser.notificationsEnabled !== undefined) {
            useUserStore.getState().setNotificationsEnabled(savedUser.notificationsEnabled);
          }
          connectSocket(savedToken);
          syncPushTokenWithBackend(savedToken).catch(() => {});

          // Refresh profile fields (avatarUrl, about, privacy) silently from backend
          fetchCurrentUser(savedToken)
            .then(async (res) => {
              if (res.success && res.user) {
                setUser(res.user);
                if (res.user.notificationsEnabled !== undefined) {
                  useUserStore.getState().setNotificationsEnabled(res.user.notificationsEnabled);
                }
                await saveUser(res.user);
              }
            })
            .catch(() => {});
        } else {
          logUserActivity('AUTH', 'No saved session found in storage; user is unauthenticated');
        }
      } catch (err: any) {
        logUserActivity('ERROR', 'Failed to restore authentication session from storage', {
          error: err?.message,
        });
      } finally {
        setIsLoading(false);
      }
    };

    checkAuthStatus();
  }, []);

  // Handle app background/foreground transitions and reconnects (Requirement 9 & 11)
  useEffect(() => {
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      logUserActivity('SYSTEM', `App state changed to "${nextAppState}"`, {
        hasToken: Boolean(token),
      });

      if (nextAppState === 'active') {
        if (token) {
          logUserActivity('SOCKET', 'App returned to foreground; verifying and connecting socket');
          connectSocket(token);
          if (!hasSyncedPushTokenForSession(token)) {
            logUserActivity('SYSTEM', 'Push token not yet synced for active session; syncing now');
            syncPushTokenWithBackend(token).catch(() => {});
          }
        }
      } else if (nextAppState === 'background') {
        if (token) {
          logUserActivity(
            'SOCKET',
            'App moved to background; disconnecting socket so remote push notifications take over',
            { pushTokenSynced: hasSyncedPushTokenForSession(token) },
          );
          disconnectSocket();
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, [token]);

  // Keep current user's profile fields synced if updated in real time
  useEffect(() => {
    if (!token) return;
    const unsubscribe = onUserProfileUpdated((profile) => {
      setUser((prev) => {
        const myId = prev?.id || prev?._id;
        if (!prev || !myId || profile.userId !== myId) return prev;
        const merged: User = {
          ...prev,
          fullName: profile.fullName || prev.fullName,
          name: profile.name || profile.fullName || prev.name,
          avatarUrl: profile.avatarUrl,
          about: profile.about ?? prev.about,
          showLastSeen: profile.showLastSeen,
        };
        saveUser(merged).catch(() => {});
        return merged;
      });
    });

    return () => {
      unsubscribe();
    };
  }, [token]);

  // Save auth state upon successful login
  const login = async (newToken: string, userData: User) => {
    logUserActivity('AUTH', `Saving authentication session for ${userData.mobileNumber || userData.email || userData.fullName}`, {
      user: userData,
    });
    setToken(newToken);
    setUser(userData);
    useUserStore.getState().updateProfile({
      displayNameOverride: '',
      bio: userData.about || 'Hey there! I am using TAVRA.',
      phoneDisplay: userData.mobileNumber || '',
    });
    if (userData.notificationsEnabled !== undefined) {
      useUserStore.getState().setNotificationsEnabled(userData.notificationsEnabled);
    }

    await saveToken(newToken);
    await saveUser(userData);

    logUserActivity('SOCKET', 'Connecting socket for authenticated user');
    connectSocket(newToken);
    syncPushTokenWithBackend(newToken).catch(() => {});
  };

  // Clear auth state upon logout
  const logout = async () => {
    logUserActivity('AUTH', `User logged out; terminating socket and clearing storage`, {
      identifier: user?.mobileNumber || user?.email || user?.fullName,
    });
    const activeToken = token;
    markPushTokenSyncedForSession(null);
    resetSocket();

    await removeToken();
    useUserStore.getState().updateProfile({
      displayNameOverride: '',
      bio: 'Hey there! I am using TAVRA.',
      phoneDisplay: '',
    });
    useChatStore.getState().setActiveChatUserId(null);
    useChatStore.getState().setSearchQuery('');
    useChatStore.getState().setTotalUnreadCount(0);

    setToken(null);
    setUser(null);

    if (activeToken) {
      await removePushToken(getCachedPushToken(), activeToken).catch(() => {});
    }
    logUserActivity('AUTH', 'Authentication storage cleared successfully');
  };

  // Merge updated profile details into AuthContext & persistent storage
  const updateUserInSession = async (partial: Partial<User>) => {
    setUser((prev) => {
      if (!prev) return prev;
      const merged = { ...prev, ...partial };
      saveUser(merged).catch(() => {});
      return merged;
    });
  };

  // Fetch latest authenticated user profile (e.g. avatarUrl, about, privacy) from backend
  const refreshUser = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetchCurrentUser(token);
      if (res.success && res.user) {
        setUser(res.user);
        if (res.user.notificationsEnabled !== undefined) {
          useUserStore.getState().setNotificationsEnabled(res.user.notificationsEnabled);
        }
        await saveUser(res.user);
      }
    } catch {
      // Ignore silent background refresh errors
    }
  }, [token]);

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, login, logout, updateUserInSession, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use AuthContext easily in components
export const useAuth = () => useContext(AuthContext);
