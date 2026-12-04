// src/services/storage.ts
// Helper functions to safely store and retrieve JWT tokens and user data.
// Uses expo-secure-store on Native (iOS/Android) and localStorage on Web.

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const TOKEN_KEY = 'whatsapp_clone_jwt_token';
const USER_KEY = 'whatsapp_clone_user_info';

// Save JWT token
export const saveToken = async (token: string): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      await SecureStore.setItemAsync(TOKEN_KEY, token);
    }
  } catch (error) {
    console.error('Error saving auth token:', error);
  }
};

// Get stored JWT token
export const getToken = async (): Promise<string | null> => {
  try {
    if (Platform.OS === 'web') {
      return localStorage.getItem(TOKEN_KEY);
    } else {
      return await SecureStore.getItemAsync(TOKEN_KEY);
    }
  } catch (error) {
    console.error('Error reading auth token:', error);
    return null;
  }
};

// Remove JWT token and user details on Logout
export const removeToken = async (): Promise<void> => {
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } else {
      await Promise.allSettled([
        SecureStore.deleteItemAsync(TOKEN_KEY),
        SecureStore.deleteItemAsync(USER_KEY),
        AsyncStorage.removeItem(USER_KEY),
      ]);
    }
  } catch (error) {
    console.error('Error clearing auth storage:', error);
  }
};

// Save logged-in user profile info in AsyncStorage on native to avoid SecureStore's 2KB limit
export const saveUser = async (user: any): Promise<void> => {
  try {
    const jsonValue = JSON.stringify(user);
    if (Platform.OS === 'web') {
      localStorage.setItem(USER_KEY, jsonValue);
    } else {
      await AsyncStorage.setItem(USER_KEY, jsonValue);
    }
  } catch (error) {
    console.error('Error saving user data:', error);
  }
};

// Get logged-in user profile info (with fallback migration from SecureStore)
export const getUser = async (): Promise<any | null> => {
  try {
    let jsonValue: string | null = null;
    if (Platform.OS === 'web') {
      jsonValue = localStorage.getItem(USER_KEY);
    } else {
      jsonValue = await AsyncStorage.getItem(USER_KEY);
      if (!jsonValue) {
        jsonValue = await SecureStore.getItemAsync(USER_KEY);
        if (jsonValue) {
          await AsyncStorage.setItem(USER_KEY, jsonValue).catch(() => {});
        }
      }
    }
    return jsonValue ? JSON.parse(jsonValue) : null;
  } catch (error) {
    console.error('Error reading user data:', error);
    return null;
  }
};
