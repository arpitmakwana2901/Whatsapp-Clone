// src/services/socketService.ts
// Manages real-time Socket.IO connection with activity logging and JWT authentication

import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/constants/api';
import {
  CallPeerSummary,
  CallStatus,
  CallType,
  LiveKitConnectionInfo,
} from '@/services/callService';
import { StatusItem, StatusViewerItem } from '@/services/statusService';
import { getToken } from '@/services/storage';
import { logUserActivity } from '@/utils/activityLogger';

export type MessageType = 'text' | 'image' | 'file' | 'audio';

export interface ReplyToMetadata {
  messageId: string;
  senderId: string;
  senderName: string;
  text: string;
  messageType?: MessageType;
}

export interface MessageReaction {
  userId: string;
  emoji: string;
}

export interface ChatMessage {
  _id?: string;
  id?: string;
  clientTempId?: string;
  text: string;
  messageType?: MessageType;
  mediaUrl?: string | null;
  fileName?: string | null;
  fileSize?: number | null;
  mimeType?: string | null;
  audioDuration?: number | null;
  waveform?: number[];
  replyTo?: ReplyToMetadata | null;
  isForwarded?: boolean;
  reactions?: MessageReaction[];
  isDeletedForEveryone?: boolean;
  isUploading?: boolean;
  uploadFailed?: boolean;
  senderId: string;
  senderName?: string;
  senderEmail?: string;
  senderAvatar?: string | null;
  senderAbout?: string;
  senderHandle?: string;
  receiverId: string;
  recipientId?: string; // alias for backward compatibility
  status?: 'sent' | 'delivered' | 'seen';
  createdAt: string;
}

export interface MessageDeletedEvent {
  messageId: string;
  deleteType: 'for_me' | 'for_everyone';
  userId?: string;
  senderId?: string;
  receiverId?: string;
}

export interface MessageReactionEvent {
  messageId: string;
  reactions: MessageReaction[];
  senderId?: string;
  receiverId?: string;
}

export interface MessageStatusUpdate {
  messageId?: string;
  messageIds?: string[];
  status: 'sent' | 'delivered' | 'seen';
  senderId?: string;
  receiverId?: string;
  byUserId?: string;
}

export interface UserStatusData {
  userId: string;
  fullName?: string;
  name?: string;
  isOnline: boolean;
  lastSeen: string | null;
  avatarUrl?: string | null;
  about?: string;
}

export interface UserProfileUpdatedEvent {
  userId: string;
  fullName: string;
  name: string;
  avatarUrl: string | null;
  about: string;
  showLastSeen: boolean;
  isOnline: boolean;
  lastSeen: string | null;
}

export interface TypingData {
  senderId: string;
  isTyping: boolean;
}

export interface CallOutgoingEvent {
  callId: string;
  roomName: string;
  callType: CallType;
  status: CallStatus;
  initiatedAt: string;
  livekit: LiveKitConnectionInfo;
  peer: CallPeerSummary;
}

export interface CallIncomingEvent {
  callId: string;
  roomName: string;
  callType: CallType;
  status: CallStatus;
  initiatedAt: string;
  caller: CallPeerSummary;
}

export interface CallAcceptedEvent {
  callId: string;
  roomName: string;
  callType: CallType;
  status: CallStatus;
  answeredAt: string;
  acceptedBy: string;
  livekit?: LiveKitConnectionInfo;
}

export interface CallFinishedEvent {
  callId: string;
  roomName: string;
  callType: CallType;
  status: CallStatus;
  durationSec?: number;
  endedBy?: string;
  rejectedBy?: string;
  endedAt?: string;
}

export interface CallBusyEvent {
  callId?: string;
  receiverId: string;
  callType: CallType;
  message: string;
}

export interface CallErrorEvent {
  message: string;
  reason?: string;
  callId?: string;
}

export interface CallActionAck {
  success: boolean;
  message?: string;
  reason?: string;
  call?: {
    id: string;
    roomName: string;
    callType: CallType;
    status: CallStatus;
    initiatedAt: string;
    peer: CallPeerSummary;
  };
  livekit?: LiveKitConnectionInfo;
}

let socket: Socket | null = null;
let currentAuthToken: string | null = null;

export const connectSocket = (authToken?: string): Socket => {
  if (authToken) {
    currentAuthToken = authToken;
  }

  if (!socket) {
    logUserActivity('SOCKET', 'Initializing Socket.IO client with JWT auth', {
      serverUrl: API_BASE_URL,
    });

    socket = io(API_BASE_URL, {
      autoConnect: false,
      transports: ['websocket'],
      auth: async (cb) => {
        // Fetch JWT token: either explicitly provided or from secure storage
        const token = currentAuthToken || (await getToken()) || '';
        cb({ token }); // Handshake vakhate token server ne pass kare chhe
      },
    });

    socket.on('connect', () => {
      logUserActivity('SOCKET', `Socket connected to server (ID: ${socket?.id})`);
    });

    socket.on('disconnect', (reason) => {
      logUserActivity('SOCKET', `Socket disconnected: ${reason}`);
    });

    socket.on('connect_error', (error) => {
      logUserActivity('ERROR', `Socket connection error: ${error.message}`, {
        url: API_BASE_URL,
      });
    });
  } else if (authToken) {
    socket.auth = { token: authToken };
  }

  if (!socket.connected) {
    logUserActivity('SOCKET', 'Establishing connection to Socket server...');
    socket.connect();
  }

  return socket;
};

export const sendMessage = (message: ChatMessage): void => {
  if (!socket?.connected) {
    logUserActivity('ERROR', 'Socket is not connected. Message could not be transmitted.', {
      message,
    });
    console.warn('Socket is not connected. Message not sent.');
    return;
  }

  logUserActivity('SOCKET', 'Emitting "send_message" event to server', {
    senderId: message.senderId,
    receiverId: message.receiverId,
    messageType: message.messageType || 'text',
    textLength: message.text?.length || 0,
  });
  socket.emit('send_message', message);
};

export const deleteMessageSocket = (
  messageId: string,
  deleteType: 'for_me' | 'for_everyone',
): void => {
  if (!messageId) return;
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "delete_message" (${deleteType}) for ${messageId}`);
  activeSocket.emit('delete_message', { messageId, deleteType });
};

export const onMessageDeleted = (
  callback: (event: MessageDeletedEvent) => void,
): (() => void) => {
  const activeSocket = connectSocket();
  const handler = (event: MessageDeletedEvent) => {
    logUserActivity('SOCKET', `Received "message_deleted" (${event.deleteType})`, event);
    callback(event);
  };
  activeSocket.on('message_deleted', handler);
  return () => {
    activeSocket.off('message_deleted', handler);
  };
};

export const reactToMessageSocket = (messageId: string, emoji: string): void => {
  if (!messageId || !emoji) return;
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "react_message" (${emoji}) for ${messageId}`);
  activeSocket.emit('react_message', { messageId, emoji });
};

export const onMessageReactionUpdated = (
  callback: (event: MessageReactionEvent) => void,
): (() => void) => {
  const activeSocket = connectSocket();
  const handler = (event: MessageReactionEvent) => {
    logUserActivity('SOCKET', `Received "message_reaction_updated" for ${event.messageId}`);
    callback(event);
  };
  activeSocket.on('message_reaction_updated', handler);
  return () => {
    activeSocket.off('message_reaction_updated', handler);
  };
};

export const onReceiveMessage = (
  callback: (message: ChatMessage) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handler = (message: ChatMessage) => {
    logUserActivity('SOCKET', 'Incoming "receive_message" event received from server', {
      messageId: message._id || message.id,
      senderId: message.senderId,
      receiverId: message.receiverId,
      messageType: message.messageType || 'text',
      textLength: message.text?.length || 0,
    });
    callback(message);
  };

  activeSocket.on('receive_message', handler);

  // Return cleanup function to remove the listener
  return () => {
    activeSocket.off('receive_message', handler);
  };
};

export const onMessageError = (
  callback: (errorData: { message: string; error?: string }) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handler = (errorData: { message: string; error?: string }) => {
    logUserActivity('ERROR', 'Received message_error event from server', errorData);
    callback(errorData);
  };

  activeSocket.on('message_error', handler);

  return () => {
    activeSocket.off('message_error', handler);
  };
};

// Notify server that a message was received and is delivered to this device
export const notifyMessageDelivered = (messageId: string): void => {
  if (!messageId) return;
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "message_delivered" for message ID: ${messageId}`);
  activeSocket.emit('message_delivered', { messageId });
};

// Notify server that messages from a contact have been seen by this user
export const markMessagesSeen = (contactId: string, messageId?: string): void => {
  if (!contactId && !messageId) return;
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "mark_messages_seen" for contact: ${contactId}`);
  activeSocket.emit('mark_messages_seen', { contactId, messageId });
};

// Listen for message status updates (sent -> delivered -> seen)
export const onMessageStatusUpdate = (
  callback: (update: MessageStatusUpdate) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handleUpdate = (update: MessageStatusUpdate) => {
    logUserActivity('SOCKET', `Received message status update: ${update.status}`, update);
    callback(update);
  };

  activeSocket.on('message_status_update', handleUpdate);
  activeSocket.on('messages_delivered', handleUpdate);
  activeSocket.on('messages_seen', handleUpdate);

  return () => {
    activeSocket.off('message_status_update', handleUpdate);
    activeSocket.off('messages_delivered', handleUpdate);
    activeSocket.off('messages_seen', handleUpdate);
  };
};

// Listen for message_sent confirmation from server with real database _id
export const onMessageSent = (
  callback: (message: ChatMessage) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handleSent = (message: ChatMessage) => {
    logUserActivity('SOCKET', 'Received "message_sent" confirmation from server', {
      id: message._id || message.id,
    });
    callback(message);
  };

  activeSocket.on('message_sent', handleSent);

  return () => {
    activeSocket.off('message_sent', handleSent);
  };
};

// Request current online/offline & last seen status of a specific user
export const requestUserStatus = (userId: string): void => {
  const activeSocket = connectSocket();
  if (activeSocket.connected) {
    activeSocket.emit('get_user_status', { userId });
  } else {
    // If socket is still connecting, emit once connected
    activeSocket.once('connect', () => {
      activeSocket.emit('get_user_status', { userId });
    });
  }
};

// Listen for user status updates (both direct response and real-time broadcast)
export const onUserStatus = (
  callback: (status: UserStatusData) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handleStatus = (statusData: UserStatusData) => {
    callback(statusData);
  };

  activeSocket.on('user_status', handleStatus);
  activeSocket.on('user_status_change', handleStatus);

  return () => {
    activeSocket.off('user_status', handleStatus);
    activeSocket.off('user_status_change', handleStatus);
  };
};

// Listen for real-time profile updates (avatar, display name, bio, privacy)
export const onUserProfileUpdated = (
  callback: (event: UserProfileUpdatedEvent) => void,
): (() => void) => {
  const activeSocket = connectSocket();
  const handler = (event: UserProfileUpdatedEvent) => {
    logUserActivity('SOCKET', `Received "user_profile_updated" for ${event.userId}`);
    callback(event);
  };
  activeSocket.on('user_profile_updated', handler);
  return () => {
    activeSocket.off('user_profile_updated', handler);
  };
};

// Listen for socket connection / reconnection events
export const onSocketConnect = (callback: () => void): (() => void) => {
  const activeSocket = connectSocket();
  activeSocket.on('connect', callback);

  return () => {
    activeSocket.off('connect', callback);
  };
};

// Emit typing start event to recipient
export const sendTypingStart = (receiverId: string): void => {
  if (!receiverId) return;
  const activeSocket = connectSocket();
  activeSocket.emit('typing_start', { receiverId });
};

// Emit typing stop event to recipient
export const sendTypingStop = (receiverId: string): void => {
  if (!receiverId) return;
  const activeSocket = connectSocket();
  activeSocket.emit('typing_stop', { receiverId });
};

// Listen for typing events from contacts
export const onUserTyping = (
  callback: (data: TypingData) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handleTyping = (data: TypingData) => {
    callback(data);
  };

  activeSocket.on('user_typing', handleTyping);

  return () => {
    activeSocket.off('user_typing', handleTyping);
  };
};

// -------------------------------------------------------------
// Voice & Video Call Signaling (Socket.IO)
// -------------------------------------------------------------
const subscribeSocketEvent = <T>(
  eventName: string,
  callback: (payload: T) => void,
): (() => void) => {
  const activeSocket = connectSocket();
  const handler = (payload: T) => {
    callback(payload);
  };
  activeSocket.on(eventName, handler);
  return () => {
    activeSocket.off(eventName, handler);
  };
};

export const emitInitiateCall = (
  receiverId: string,
  callType: CallType,
  ack?: (response: CallActionAck) => void,
): void => {
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "call:initiate" (${callType}) to ${receiverId}`, {
    socketConnected: activeSocket.connected,
    socketId: activeSocket.id || null,
  });
  activeSocket.emit('call:initiate', { receiverId, callType }, ack);
};

export const emitAcceptCall = (
  callId: string,
  ack?: (response: CallActionAck) => void,
): void => {
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "call:accept" for call ${callId}`);
  activeSocket.emit('call:accept', { callId }, ack);
};

export const emitRejectCall = (
  callId: string,
  ack?: (response: CallActionAck) => void,
): void => {
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "call:reject" for call ${callId}`);
  activeSocket.emit('call:reject', { callId }, ack);
};

export const emitEndCall = (
  callId: string,
  ack?: (response: CallActionAck) => void,
): void => {
  const activeSocket = connectSocket();
  logUserActivity('SOCKET', `Emitting "call:end" for call ${callId}`);
  activeSocket.emit('call:end', { callId }, ack);
};

export const onCallOutgoing = (cb: (event: CallOutgoingEvent) => void) =>
  subscribeSocketEvent<CallOutgoingEvent>('call:outgoing', cb);

export const onCallIncoming = (cb: (event: CallIncomingEvent) => void) =>
  subscribeSocketEvent<CallIncomingEvent>('call:incoming', cb);

export const onCallAccepted = (cb: (event: CallAcceptedEvent) => void) =>
  subscribeSocketEvent<CallAcceptedEvent>('call:accepted', cb);

export const onCallRejected = (cb: (event: CallFinishedEvent) => void) =>
  subscribeSocketEvent<CallFinishedEvent>('call:rejected', cb);

export const onCallEnded = (cb: (event: CallFinishedEvent) => void) =>
  subscribeSocketEvent<CallFinishedEvent>('call:ended', cb);

export const onCallMissed = (cb: (event: CallFinishedEvent) => void) =>
  subscribeSocketEvent<CallFinishedEvent>('call:missed', cb);

export const onCallBusy = (cb: (event: CallBusyEvent) => void) =>
  subscribeSocketEvent<CallBusyEvent>('call:busy', cb);

export const onCallError = (cb: (event: CallErrorEvent) => void) =>
  subscribeSocketEvent<CallErrorEvent>('call:error', cb);

export interface StatusDeletedEvent {
  statusId: string;
  userId: string;
}

export interface StatusViewedEvent {
  statusId: string;
  ownerId: string;
  viewsCount: number;
  viewer: StatusViewerItem;
}

export const onStatusCreated = (cb: (status: StatusItem) => void) =>
  subscribeSocketEvent<StatusItem>('status:created', cb);

export const onStatusDeleted = (cb: (event: StatusDeletedEvent) => void) =>
  subscribeSocketEvent<StatusDeletedEvent>('status:deleted', cb);

export const onStatusViewed = (cb: (event: StatusViewedEvent) => void) =>
  subscribeSocketEvent<StatusViewedEvent>('status:viewed', cb);

// Disconnect socket temporarily (e.g. app goes into background)
// Preserves the socket instance and listeners so they resume automatically on reconnect
export const disconnectSocket = (): void => {
  if (socket?.connected) {
    logUserActivity('SOCKET', 'Disconnecting socket temporarily (background/sleep)');
    socket.disconnect();
  }
};

// Reset and destroy socket completely (e.g. on user logout)
export const resetSocket = (): void => {
  if (socket) {
    logUserActivity('SOCKET', 'Terminating socket completely on user logout');
    socket.disconnect();
    socket.removeAllListeners();
    socket = null;
    currentAuthToken = null;
  }
};

export const getSocket = (): Socket | null => socket;
