// src/services/livekitRuntime.ts
// Safe runtime loader for @livekit/react-native so Expo Go and Web never crash at import time.

import { isRunningInExpoGo } from 'expo';
import { NativeModules, Platform } from 'react-native';

export type LiveKitReactNativeModule = typeof import('@livekit/react-native');

let globalsRegistered = false;
let cachedModule: LiveKitReactNativeModule | null = null;

/**
 * Returns true only when running in a native build that bundles WebRTCModule
 * (i.e. Development / Preview / Production build, NOT Expo Go or Web).
 */
export const isLiveKitNativeAvailable = (): boolean => {
  if (Platform.OS === 'web') return false;
  if (isRunningInExpoGo()) return false;
  return Boolean((NativeModules as Record<string, unknown>)?.WebRTCModule);
};

export const getLiveKitModule = (): LiveKitReactNativeModule | null => {
  if (!isLiveKitNativeAvailable()) return null;
  if (cachedModule) return cachedModule;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('@livekit/react-native') as LiveKitReactNativeModule;
    return cachedModule;
  } catch (error) {
    console.warn('[LIVEKIT] Failed to load @livekit/react-native:', error);
    return null;
  }
};

export const ensureLiveKitGlobalsRegistered = (): boolean => {
  if (globalsRegistered) return true;
  const lk = getLiveKitModule();
  if (!lk) return false;

  try {
    lk.registerGlobals();
    globalsRegistered = true;
    return true;
  } catch (error) {
    console.warn('[LIVEKIT] registerGlobals failed:', error);
    return false;
  }
};
