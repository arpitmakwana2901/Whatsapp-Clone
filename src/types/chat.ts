import { UserItem } from '@/services/userService';
import { ChatMessage, MessageReaction } from '@/services/socketService';
import { ConversationSummary } from '@/services/messageService';

export type ChatFilter = 'Chats' | 'Unread' | 'Groups' | 'Favourites';

export type ChatListRow =
  | {
      type: 'header';
      id: string;
      title: string;
      count: number;
    }
  | {
      type: 'chat';
      id: string;
      user: UserItem;
      conversation?: ConversationSummary;
      isTyping: boolean;
      isPinned: boolean;
      isMuted: boolean;
      isFavorite: boolean;
      isArchived: boolean;
    };

export interface MockChat {
  id: string;
  name: string;
  handle: string;
  email: string;
  avatarColor?: string;
  isOnline: boolean;
  isGroup?: boolean;
  lastSeen: string;
  lastMessage: string;
  lastMessageAt: string;
  lastMessageStatus: 'sent' | 'delivered' | 'seen';
  isOutgoing: boolean;
  unreadCount: number;
  isPinned: boolean;
  isMuted: boolean;
  isFavorite: boolean;
}

export interface MockCallLog {
  id: string;
  name: string;
  handle: string;
  callType: 'audio' | 'video';
  direction: 'incoming' | 'outgoing' | 'missed';
  timestamp: string;
  duration?: string;
  isOnline: boolean;
}

export interface MockStatusStory {
  id: string;
  name: string;
  handle: string;
  caption: string;
  timestamp: string;
  viewed: boolean;
  accentPair: readonly [string, string];
}

export interface MockCommunityGroup {
  id: string;
  name: string;
  description: string;
  memberCount: number;
  unreadCount: number;
  lastActivity: string;
  tag: string;
  announcementPreview?: string;
  subgroups?: string[];
  accentColor?: string;
}

export type { ChatMessage, ConversationSummary, MessageReaction, UserItem };
