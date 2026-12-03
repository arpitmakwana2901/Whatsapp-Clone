import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

interface UserPrefsState {
  displayNameOverride: string;
  bio: string;
  phoneDisplay: string;
  notificationsEnabled: boolean;
  readReceiptsEnabled: boolean;
  showOnlineStatus: boolean;
  hapticsEnabled: boolean;
  updateProfile: (payload: {
    displayNameOverride?: string;
    bio?: string;
    phoneDisplay?: string;
  }) => void;
  toggleNotifications: () => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  toggleReadReceipts: () => void;
  toggleOnlineStatus: () => void;
  toggleHaptics: () => void;
}

export const useUserStore = create<UserPrefsState>()(
  persist(
    (set) => ({
      displayNameOverride: '',
      bio: 'Building at light speed on TAVRA Aurora',
      phoneDisplay: '+1 (415) 890-4312',
      notificationsEnabled: true,
      readReceiptsEnabled: true,
      showOnlineStatus: true,
      hapticsEnabled: true,
      updateProfile: (payload) =>
        set((state) => ({
          displayNameOverride:
            payload.displayNameOverride !== undefined
              ? payload.displayNameOverride
              : state.displayNameOverride,
          bio: payload.bio !== undefined ? payload.bio : state.bio,
          phoneDisplay:
            payload.phoneDisplay !== undefined
              ? payload.phoneDisplay
              : state.phoneDisplay,
        })),
      toggleNotifications: () =>
        set((state) => ({ notificationsEnabled: !state.notificationsEnabled })),
      setNotificationsEnabled: (enabled) =>
        set({ notificationsEnabled: enabled }),
      toggleReadReceipts: () =>
        set((state) => ({ readReceiptsEnabled: !state.readReceiptsEnabled })),
      toggleOnlineStatus: () =>
        set((state) => ({ showOnlineStatus: !state.showOnlineStatus })),
      toggleHaptics: () =>
        set((state) => ({ hapticsEnabled: !state.hapticsEnabled })),
    }),
    {
      name: 'aurora-user-prefs-storage',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
