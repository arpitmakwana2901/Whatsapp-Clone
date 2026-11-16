// src/services/socketService.ts
// Manages real-time Socket.IO connection with activity logging and JWT authentication

import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/constants/api';
import { getToken } from '@/services/storage';
import { logUserActivity } from '@/utils/activityLogger';

export interface ChatMessage {
  _id?: string;
  id?: string;
  text: string;
  senderId: string;
  receiverId: string;
  recipientId?: string; // alias for backward compatibility
  createdAt: string;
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
    textLength: message.text.length,
  });
  socket.emit('send_message', message);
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
      textLength: message.text.length,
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

export const disconnectSocket = (): void => {
  if (socket) {
    logUserActivity('SOCKET', 'Disconnecting socket on user request');
    socket.disconnect();
    socket = null;
    currentAuthToken = null;
  }
};

export const getSocket = (): Socket | null => socket;
