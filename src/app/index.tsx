// src/app/index.tsx
// Chats Tab Screen - Displays registered users list and handles chat navigation

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Redirect, useRouter } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { fetchAllUsers, UserItem } from '@/services/userService';
import { logUserActivity } from '@/utils/activityLogger';

export default function ChatsScreen() {
  const router = useRouter();
  const { user, token, isLoading: isAuthLoading, logout } = useAuth();

  // State for users list, loading, refreshing, and errors
  const [users, setUsers] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  // Function to load users from backend API
  const loadUsers = async () => {
    setErrorMessage('');
    logUserActivity('SYSTEM', 'Fetching registered users from backend...');
    try {
      const response = await fetchAllUsers(token);

      if (response.success && Array.isArray(response.data)) {
        // Exclude the currently logged-in user from the list
        const filteredUsers = response.data.filter((item) => {
          const isSameId = user?.id && item._id === user.id;
          const isSameEmail =
            user?.email && item.email.toLowerCase() === user.email.toLowerCase();
          return !isSameId && !isSameEmail;
        });

        logUserActivity('SYSTEM', 'Users list loaded successfully', {
          totalRegistered: response.data.length,
          availableContactsCount: filteredUsers.length,
        });
        setUsers(filteredUsers);
      } else {
        const fetchErr = response.message || 'Failed to fetch registered users.';
        logUserActivity('ERROR', 'Failed to fetch registered users', { error: fetchErr });
        setErrorMessage(fetchErr);
      }
    } catch (err: any) {
      const netErr = 'Network error. Could not connect to the backend server.';
      logUserActivity('ERROR', netErr, { error: err?.message });
      setErrorMessage(netErr);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Fetch users when screen loads or token changes
  useEffect(() => {
    if (token) {
      logUserActivity('NAV', 'Viewing Chats tab (Home)', { currentUser: user?.email });
      // eslint-disable-next-line react-hooks/set-state-in-effect
      loadUsers();
    }
  }, [token]);

  // Pull-to-refresh handler
  const handleRefresh = () => {
    logUserActivity('INTERACTION', 'User pulled to refresh contact list');
    setRefreshing(true);
    loadUsers();
  };

  // Navigate to individual chat screen
  const handleOpenChat = (selectedUser: UserItem) => {
    logUserActivity('INTERACTION', `User tapped contact "${selectedUser.name}" to open chat`, {
      contactId: selectedUser._id,
      name: selectedUser.name,
      email: selectedUser.email,
    });
    router.push({
      pathname: '/chat' as any,
      params: {
        userId: selectedUser._id,
        userName: selectedUser.name,
        userEmail: selectedUser.email,
      },
    });
  };

  // If authentication state is still loading from SecureStore, wait
  if (isAuthLoading) {
    return null;
  }

  // If not logged in, redirect to login screen
  if (!token) {
    return <Redirect href={'/login' as any} />;
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      {/* Top Header Bar */}
      <View style={styles.headerBar}>
        <View>
          <Text style={styles.appTitle}>WhatsApp</Text>
          <Text style={styles.userGreeting}>
            Logged in as <Text style={styles.boldName}>{user?.fullName || user?.name || 'User'}</Text>
            {user?.userId ? ` (@${user.userId})` : ''}
          </Text>
        </View>

        {/* Logout Button */}
        <Pressable
          style={({ pressed }) => [styles.logoutBtn, pressed && styles.pressed]}
          onPress={() => {
            logUserActivity('INTERACTION', 'User clicked Logout button');
            logout();
          }}
        >
          <Text style={styles.logoutBtnText}>Logout</Text>
        </Pressable>
      </View>

      {/* Subheader Title */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Select contact to chat</Text>
        {users.length > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{users.length}</Text>
          </View>
        ) : null}
      </View>

      {/* Main Content Area */}
      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#008069" />
          <Text style={styles.loadingText}>Loading registered users...</Text>
        </View>
      ) : errorMessage && users.length === 0 ? (
        <View style={styles.centered}>
          <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
          <Pressable style={styles.retryBtn} onPress={loadUsers}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item._id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              colors={['#008069']}
              tintColor="#008069"
            />
          }
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListEmptyComponent={() => (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyEmoji}>👥</Text>
              <Text style={styles.emptyTitle}>No other users found</Text>
              <Text style={styles.emptySubtitle}>
                Register another account on a different device or browser to test one-to-one chatting.
              </Text>
              <Pressable style={styles.retryBtn} onPress={loadUsers}>
                <Text style={styles.retryBtnText}>Refresh List</Text>
              </Pressable>
            </View>
          )}
          renderItem={({ item }) => {
            const initial = item.name ? item.name.charAt(0).toUpperCase() : '?';
            return (
              <Pressable
                style={({ pressed }) => [
                  styles.userRow,
                  pressed && styles.userRowPressed,
                ]}
                onPress={() => handleOpenChat(item)}
              >
                {/* Circular Avatar */}
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{initial}</Text>
                </View>

                {/* User Info */}
                <View style={styles.userInfo}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.userEmail} numberOfLines={1}>
                    {item.userId ? `@${item.userId} • ` : ''}{item.email}
                  </Text>
                </View>

                {/* Chat Action Icon */}
                <View style={styles.chatAction}>
                  <Text style={styles.chatActionText}>Chat 💬</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  headerBar: {
    backgroundColor: '#008069',
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  appTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  userGreeting: {
    fontSize: 12,
    color: '#E8F5E9',
    marginTop: 2,
  },
  boldName: {
    fontWeight: '700',
    color: '#FFFFFF',
  },
  logoutBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  logoutBtnText: {
    color: '#008069',
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#F0F2F5',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#667781',
    textTransform: 'uppercase',
  },
  badge: {
    marginLeft: 8,
    backgroundColor: '#25D366',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  loadingText: {
    marginTop: 12,
    color: '#667781',
    fontSize: 14,
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: '#008069',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    marginTop: 12,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  userRowPressed: {
    backgroundColor: '#F5F6F6',
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#008069',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111B21',
    marginBottom: 4,
  },
  userEmail: {
    fontSize: 13,
    color: '#667781',
  },
  chatAction: {
    backgroundColor: '#E7FCE3',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  chatActionText: {
    color: '#008069',
    fontSize: 12,
    fontWeight: '600',
  },
  separator: {
    height: 1,
    backgroundColor: '#F0F2F5',
    marginLeft: 78,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingVertical: 60,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111B21',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#667781',
    textAlign: 'center',
    lineHeight: 20,
  },
});
