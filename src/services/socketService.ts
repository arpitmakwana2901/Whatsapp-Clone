// src/services/socketService.ts
// Manages real-time Socket.IO connection with activity logging

import { io, Socket } from 'socket.io-client';
import { API_BASE_URL } from '@/constants/api';
import { logUserActivity } from '@/utils/activityLogger';

export interface ChatMessage {
  text: string;
  senderId: string;
  createdAt: string;
}

let socket: Socket | null = null;

export const connectSocket = (): Socket => {
  if (!socket) {
    logUserActivity('SOCKET', 'Initializing Socket.IO client', { serverUrl: API_BASE_URL });
    socket = io(API_BASE_URL, {
      autoConnect: false,
      transports: ['websocket'],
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

  logUserActivity('SOCKET', 'Emitting "send_message" event to server', { message });
  socket.emit('send_message', message);
};

export const onReceiveMessage = (
  callback: (message: ChatMessage) => void,
): (() => void) => {
  const activeSocket = connectSocket();

  const handler = (message: ChatMessage) => {
    logUserActivity('SOCKET', 'Incoming "receive_message" event received from server', {
      senderId: message.senderId,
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

export const disconnectSocket = (): void => {
  if (socket) {
    logUserActivity('SOCKET', 'Disconnecting socket on user request');
    socket.disconnect();
  }
};

export const getSocket = (): Socket | null => socket;
