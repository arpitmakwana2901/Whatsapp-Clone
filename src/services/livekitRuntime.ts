// src/services/livekitRuntime.ts
// Safe runtime loader for @livekit/react-native so Expo Go and Web never crash at import time.

import { isRunningInExpoGo } from 'expo';
import { NativeModules, Platform } from 'react-native';

export type LiveKitReactNativeModule = typeof import('@livekit/react-native');

let globalsRegistered = false;
let cachedModule: LiveKitReactNativeModule | null = null;

const getNativeModulesRecord = (): Record<string, unknown> =>
  (NativeModules as Record<string, unknown>) || {};

const hasWebRTCNativeModule = (): boolean => {
  const modules = getNativeModulesRecord();
  return Boolean(modules.LKRNWebRTCModule || modules.WebRTCModule);
};

const hasLiveKitNativeModule = (): boolean => {
  const modules = getNativeModulesRecord();
  return Boolean(modules.LivekitReactNativeModule);
};

/**
 * Returns true only when running in a native build that bundles
 * @livekit/react-native and @livekit/react-native-webrtc
 * (i.e. Development / Preview / Production build, NOT Expo Go or Web).
 */
export const isLiveKitNativeAvailable = (): boolean => {
  if (Platform.OS === 'web') return false;
  if (isRunningInExpoGo()) return false;
  return hasWebRTCNativeModule() && hasLiveKitNativeModule();
};

export const getLiveKitRuntimeDiagnostics = () => ({
  platform: Platform.OS,
  isExpoGo: isRunningInExpoGo(),
  hasWebRTCModule: hasWebRTCNativeModule(),
  hasLiveKitModule: hasLiveKitNativeModule(),
  nativeAvailable: isLiveKitNativeAvailable(),
});

export const getLiveKitModule = (): LiveKitReactNativeModule | null => {
  if (!isLiveKitNativeAvailable()) {
    console.warn('[LIVEKIT] Native LiveKit unavailable:', getLiveKitRuntimeDiagnostics());
    return null;
  }
  if (cachedModule) return cachedModule;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedModule = require('@livekit/react-native') as LiveKitReactNativeModule;
    console.log('[LIVEKIT] Loaded @livekit/react-native module successfully');
    return cachedModule;
  } catch (error) {
    console.warn('[LIVEKIT] Failed to load @livekit/react-native:', error);
    return null;
  }
};

export const ensureLiveKitGlobalsRegistered = (): boolean => {
  if (globalsRegistered) return true;
  const lk = getLiveKitModule();
  if (!lk) {
    console.warn('[LIVEKIT] Cannot registerGlobals: getLiveKitModule() returned null');
    return false;
  }

  try {
    lk.registerGlobals();
    globalsRegistered = true;
    console.log('[LIVEKIT] registerGlobals() succeeded');
    return true;
  } catch (error) {
    console.warn('[LIVEKIT] registerGlobals failed:', error);
    return false;
  }
};
