import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { ChatFilter } from '@/types/chat';

interface ChatUIState {
  activeChatUserId: string | null;
  activeFilter: ChatFilter;
  searchQuery: string;
  totalUnreadCount: number;
  pinnedIds: string[];
  archivedIds: string[];
  mutedIds: string[];
  favoriteIds: string[];
  hiddenIds: string[];
  setActiveChatUserId: (chatId: string | null) => void;
  setActiveFilter: (filter: ChatFilter) => void;
  setSearchQuery: (query: string) => void;
  setTotalUnreadCount: (count: number) => void;
  togglePin: (chatId: string) => void;
  toggleArchive: (chatId: string) => void;
  toggleMute: (chatId: string) => void;
  toggleFavorite: (chatId: string) => void;
  hideChat: (chatId: string) => void;
  hideChats: (chatIds: string[]) => void;
  restoreHiddenChat: (chatId: string) => void;
  resetArchivedAndHidden: () => void;
}

const toggleInList = (list: string[], id: string): string[] =>
  list.includes(id) ? list.filter((item) => item !== id) : [...list, id];

export const useChatStore = create<ChatUIState>()(
  persist(
    (set) => ({
      activeChatUserId: null,
      activeFilter: 'Chats',
      searchQuery: '',
      totalUnreadCount: 0,
      pinnedIds: [],
      archivedIds: [],
      mutedIds: [],
      favoriteIds: [],
      hiddenIds: [],
      setActiveChatUserId: (activeChatUserId) => set({ activeChatUserId }),
      setActiveFilter: (activeFilter) => set({ activeFilter }),
      setSearchQuery: (searchQuery) => set({ searchQuery }),
      setTotalUnreadCount: (totalUnreadCount) => set({ totalUnreadCount }),
      togglePin: (chatId) =>
        set((state) => ({
          pinnedIds: toggleInList(state.pinnedIds, chatId),
        })),
      toggleArchive: (chatId) =>
        set((state) => ({
          archivedIds: toggleInList(state.archivedIds, chatId),
        })),
      toggleMute: (chatId) =>
        set((state) => ({
          mutedIds: toggleInList(state.mutedIds, chatId),
        })),
      toggleFavorite: (chatId) =>
        set((state) => ({
          favoriteIds: toggleInList(state.favoriteIds, chatId),
        })),
      hideChat: (chatId) =>
        set((state) => ({
          hiddenIds: state.hiddenIds.includes(chatId)
            ? state.hiddenIds
            : [...state.hiddenIds, chatId],
        })),
      hideChats: (chatIds) =>
        set((state) => ({
          hiddenIds: Array.from(new Set([...state.hiddenIds, ...chatIds])),
        })),
      restoreHiddenChat: (chatId) =>
        set((state) => ({
          hiddenIds: state.hiddenIds.filter((id) => id !== chatId),
          archivedIds: state.archivedIds.filter((id) => id !== chatId),
        })),
      resetArchivedAndHidden: () => set({ archivedIds: [], hiddenIds: [] }),
    }),
    {
      name: 'aurora-chat-ui-storage',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        pinnedIds: state.pinnedIds,
        archivedIds: state.archivedIds,
        mutedIds: state.mutedIds,
        favoriteIds: state.favoriteIds,
        hiddenIds: state.hiddenIds,
      }),
    },
  ),
);
