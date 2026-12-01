// src/context/AuthContext.tsx
// React Context to manage authentication state across the app with activity logging

import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { fetchCurrentUser } from '@/services/authService';
import { getToken, getUser, removeToken, saveToken, saveUser } from '@/services/storage';
import {
  connectSocket,
  disconnectSocket,
  resetSocket,
} from '@/services/socketService';
import { logUserActivity } from '@/utils/activityLogger';

export interface User {
  id?: string;
  _id?: string;
  name?: string;
  fullName: string;
  userId: string;
  email: string;
  isEmailVerified?: boolean;
  avatarUrl?: string | null;
  about?: string;
  showLastSeen?: boolean;
  showReadReceipts?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, userData: User) => Promise<void>;
  logout: () => Promise<void>;
  updateUserInSession: (partial: Partial<User>) => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isLoading: true,
  login: async () => {},
  logout: async () => {},
  updateUserInSession: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Check if user is already logged in on app startup
  useEffect(() => {
    const checkAuthStatus = async () => {
      try {
        const savedToken = await getToken();
        const savedUser = await getUser();

        if (savedToken && savedUser) {
          logUserActivity('AUTH', 'Restored authenticated session from storage', {
            email: savedUser.email,
            name: savedUser.name,
          });
          setToken(savedToken);
          setUser(savedUser);
          connectSocket(savedToken);

          // Refresh profile fields (avatarUrl, about, privacy) silently from backend
          fetchCurrentUser(savedToken)
            .then(async (res) => {
              if (res.success && res.user) {
                setUser(res.user);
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
        }
      } else if (nextAppState === 'background') {
        if (token) {
          logUserActivity('SOCKET', 'App moved to background; disconnecting socket');
          disconnectSocket();
        }
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);

    return () => {
      subscription.remove();
    };
  }, [token]);

  // Save auth state upon successful login
  const login = async (newToken: string, userData: User) => {
    logUserActivity('AUTH', `Saving authentication session for ${userData.email}`, {
      user: userData,
    });
    setToken(newToken);
    setUser(userData);

    await saveToken(newToken);
    await saveUser(userData);

    logUserActivity('SOCKET', 'Connecting socket for authenticated user');
    connectSocket(newToken);
  };

  // Clear auth state upon logout
  const logout = async () => {
    logUserActivity('AUTH', `User logged out; terminating socket and clearing storage`, {
      email: user?.email,
    });
    resetSocket();

    setToken(null);
    setUser(null);

    await removeToken();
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

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, login, logout, updateUserInSession }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// Custom hook to use AuthContext easily in components
export const useAuth = () => useContext(AuthContext);
