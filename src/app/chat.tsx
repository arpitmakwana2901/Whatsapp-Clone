import { Ionicons } from '@expo/vector-icons';
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import * as Clipboard from 'expo-clipboard';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Camera,
  ChevronLeft,
  FileText,
  Images,
  Info,
  Mic,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  Send,
  Smile,
  Sparkles,
  Star,
  Trash2,
  Video,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  BackHandler,
  GestureResponderHandlers,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ContactInfoModal } from '@/components/chat/ContactInfoModal';
import { ForwardMessageModal } from '@/components/chat/ForwardMessageModal';
import {
  MediaPreviewModal,
  PendingMediaAttachment,
} from '@/components/chat/MediaPreviewModal';
import { MessageActionModal } from '@/components/chat/MessageActionModal';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { SwipeableMessage } from '@/components/chat/SwipeableMessage';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { GradientButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { useAuth } from '@/context/AuthContext';
import {
  fetchChatHistory,
  getMessagePreviewLabel,
  uploadMediaFile,
} from '@/services/messageService';
import {
  ChatMessage,
  ReplyToMetadata,
  connectSocket,
  deleteMessageSocket,
  markMessagesSeen,
  notifyMessageDelivered,
  onMessageDeleted,
  onMessageError,
  onMessageReactionUpdated,
  onMessageSent,
  onMessageStatusUpdate,
  onReceiveMessage,
  onSocketConnect,
  onUserProfileUpdated,
  onUserStatus,
  onUserTyping,
  reactToMessageSocket,
  requestUserStatus,
  sendMessage,
  sendTypingStart,
  sendTypingStop,
} from '@/services/socketService';
import { UserItem, fetchUserStatus } from '@/services/userService';
import { useCallStore } from '@/store/useCallStore';
import { useChatStore } from '@/store/useChatStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatLastSeen } from '@/utils/formatters';

export { formatLastSeen };

const QUICK_INPUT_EMOJIS = [
  '😀', '😂', '🥰', '😍', '🤩', '🙌', '👏', '🔥',
  '✨', '❤️', '👍', '🎉', '😮', '🤔', '😭', '🙏',
  '💯', '🚀', '☕', '💼', '✅', '🥳', '😎', '🌟',
];

const getStatusRank = (status?: string): number => {
  if (status === 'seen') return 3;
  if (status === 'delivered') return 2;
  return 1;
};

const pickHigherStatus = (
  a?: 'sent' | 'delivered' | 'seen',
  b?: 'sent' | 'delivered' | 'seen',
): 'sent' | 'delivered' | 'seen' => (getStatusRank(a) >= getStatusRank(b) ? a || 'sent' : b || 'sent');

const formatDateSeparatorLabel = (isoDate: string): string => {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return 'Today';
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }

  return date.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  });
};

export const renderStatusIcon = (
  status?: 'sent' | 'delivered' | 'seen' | string,
) => {
  if (status === 'seen') {
    return (
      <Ionicons
        name="checkmark-done"
        size={16}
        color="#34B7F1"
        testID="icon-seen"
      />
    );
  }
  if (status === 'delivered') {
    return (
      <Ionicons
        name="checkmark-done"
        size={16}
        color="#6E827B"
        testID="icon-delivered"
      />
    );
  }
  return (
    <Ionicons name="checkmark" size={15} color="#6E827B" testID="icon-sent" />
  );
};

export default function ChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();
  const { user, token } = useAuth();
  const currentUserId = user?.id || (user as { _id?: string })?._id || '';

  const { pinnedIds, favoriteIds, togglePin, toggleFavorite, restoreHiddenChat } =
    useChatStore();
  const startOutgoingCall = useCallStore((s) => s.startOutgoingCall);

  const params = useLocalSearchParams<{
    userId?: string;
    userName?: string;
    userEmail?: string;
    userAvatar?: string;
    userAbout?: string;
    userHandle?: string;
  }>();

  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(
    Boolean(params.userId),
  );
  const [historyError, setHistoryError] = useState('');
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [isContactOnline, setIsContactOnline] = useState<boolean>(false);
  const [contactLastSeen, setContactLastSeen] = useState<string | null>(null);
  const [contactProfileOverride, setContactProfileOverride] = useState<{
    forId: string;
    avatarUrl?: string | null;
    about?: string;
    displayName?: string;
    handle?: string;
  } | null>(null);
  const [isContactTyping, setIsContactTyping] = useState<boolean>(false);
  const [isContactInfoVisible, setIsContactInfoVisible] = useState(false);

  const activeProfile =
    contactProfileOverride?.forId === (params.userId || '')
      ? contactProfileOverride
      : null;
  const contactAvatar =
    activeProfile?.avatarUrl !== undefined
      ? activeProfile.avatarUrl
      : params.userAvatar || null;
  const contactAbout =
    activeProfile?.about !== undefined
      ? activeProfile.about
      : params.userAbout || '';
  const contactHandle =
    activeProfile?.handle !== undefined
      ? activeProfile.handle
      : params.userHandle || '';
  const contactDisplayName =
    activeProfile?.displayName || params.userName || 'Chat';

  // Rich messaging UI states
  const [replyingTo, setReplyingTo] = useState<ReplyToMetadata | null>(null);
  const [actionTargetMessage, setActionTargetMessage] =
    useState<ChatMessage | null>(null);
  const [forwardTargetMessage, setForwardTargetMessage] =
    useState<ChatMessage | null>(null);
  const [isAttachmentSheetVisible, setIsAttachmentSheetVisible] =
    useState(false);
  const [isEmojiTrayVisible, setIsEmojiTrayVisible] = useState(false);
  const [isMoreMenuVisible, setIsMoreMenuVisible] = useState(false);
  const [pendingMedia, setPendingMedia] =
    useState<PendingMediaAttachment | null>(null);
  const [viewerImageUrl, setViewerImageUrl] = useState<string | null>(null);
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [toastText, setToastText] = useState<string | null>(null);

  // Voice recording states
  const [isRecordingUI, setIsRecordingUI] = useState(false);
  const [isSlideCancelling, setIsSlideCancelling] = useState(false);
  const [liveWaveform, setLiveWaveform] = useState<number[]>([]);

  const audioRecorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recorderState = useAudioRecorderState(audioRecorder, 100);

  const isInitialLoadRef = useRef(true);
  const isScreenFocusedRef = useRef(false);
  const pendingStatusByIdRef = useRef<
    Record<string, 'sent' | 'delivered' | 'seen'>
  >({});
  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingEmittedRef = useRef<boolean>(false);
  const messagePositionsRef = useRef<Record<string, number>>({});
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isPressActiveRef = useRef(false);
  const isRecordingActiveRef = useRef(false);
  const isCancelSlideRef = useRef(false);
  const recordingStartTimeRef = useRef<number>(0);
  const waveformSamplesRef = useRef<number[]>([]);
  const recorderDurationRef = useRef<number>(0);

  const contactName = contactDisplayName || params.userName || 'Chat';
  const contactEmail = params.userEmail || '';
  const contactId = params.userId || '';

  // Pulsing status dot in header
  const dotOpacity = useSharedValue(1);
  useEffect(() => {
    if (isContactOnline || isContactTyping) {
      dotOpacity.value = withRepeat(
        withSequence(
          withTiming(0.4, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      );
    } else {
      dotOpacity.value = 1;
    }
  }, [dotOpacity, isContactOnline, isContactTyping]);

  const statusDotStyle = useAnimatedStyle(() => ({
    opacity: dotOpacity.value,
  }));

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimeoutRef.current) {
      clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = setTimeout(() => {
      setToastText(null);
    }, 2400);
  }, []);

  useEffect(() => {
    if (recorderState.isRecording) {
      recorderDurationRef.current = recorderState.durationMillis;
      const meterDb =
        typeof recorderState.metering === 'number'
          ? recorderState.metering
          : -28;
      const amp = Math.max(0.16, Math.min(1, (meterDb + 55) / 55));
      waveformSamplesRef.current.push(amp);
      setLiveWaveform(waveformSamplesRef.current.slice(-24));
    }
  }, [
    recorderState.isRecording,
    recorderState.durationMillis,
    recorderState.metering,
  ]);

  const scrollToBottom = useCallback((animated = true) => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated });
    }, 100);
  }, []);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onKeyboardShow = () => {
      setIsKeyboardVisible(true);
      setIsEmojiTrayVisible(false);
      logUserActivity('INTERACTION', 'Keyboard opened in Chat screen');
      scrollToBottom(true);
    };

    const onKeyboardHide = () => {
      setIsKeyboardVisible(false);
      logUserActivity('INTERACTION', 'Keyboard closed in Chat screen');
      scrollToBottom(true);
    };

    const showSubscription = Keyboard.addListener(showEvent, onKeyboardShow);
    const hideSubscription = Keyboard.addListener(hideEvent, onKeyboardHide);

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, [scrollToBottom]);

  const isDuplicateMessage = (
    prevList: ChatMessage[],
    newMsg: ChatMessage,
  ) => {
    return prevList.some((m) => {
      if (newMsg._id && (m._id === newMsg._id || m.id === newMsg._id))
        return true;
      if (newMsg.id && (m._id === newMsg.id || m.id === newMsg.id)) return true;
      if (m._id && (m._id === newMsg._id || m._id === newMsg.id)) return true;
      if (
        newMsg.clientTempId &&
        (m._id === newMsg.clientTempId || m.id === newMsg.clientTempId)
      ) {
        return true;
      }

      if (
        m.senderId === newMsg.senderId &&
        (m.messageType || 'text') === (newMsg.messageType || 'text') &&
        m.text === newMsg.text &&
        (m.mediaUrl || null) === (newMsg.mediaUrl || null) &&
        Math.abs(
          new Date(m.createdAt).getTime() -
          new Date(newMsg.createdAt).getTime(),
        ) < 3000
      ) {
        return true;
      }

      return false;
    });
  };

  useEffect(() => {
    let isCancelled = false;

    if (!contactId) {
      return;
    }

    logUserActivity(
      'CHAT',
      `Fetching chat history from backend for "${contactName}"`,
      { contactId },
    );

    fetchChatHistory(contactId, token)
      .then((response) => {
        if (isCancelled) return;

        if (response.success && Array.isArray(response.data)) {
          const fetched = response.data;
          setMessages((prev) => {
            const prevById = new Map<string, ChatMessage>();
            const pendingTempMsgs: ChatMessage[] = [];
            for (const msg of prev) {
              const mId = msg._id || msg.id || '';
              if (mId.startsWith('temp-')) {
                pendingTempMsgs.push(msg);
              } else if (mId) {
                prevById.set(mId, msg);
              }
            }

            const merged = fetched.map((serverMsg) => {
              const sId = serverMsg._id || serverMsg.id || '';
              const existing = sId ? prevById.get(sId) : undefined;
              const bufferedStatus = sId ? pendingStatusByIdRef.current[sId] : undefined;
              const resolvedStatus = pickHigherStatus(
                pickHigherStatus(serverMsg.status, existing?.status),
                bufferedStatus,
              );
              return resolvedStatus !== serverMsg.status
                ? { ...serverMsg, status: resolvedStatus }
                : serverMsg;
            });

            const fetchedIds = new Set(merged.map((m) => m._id || m.id));
            const extras = prev.filter((m) => {
              const mId = m._id || m.id || '';
              return !mId.startsWith('temp-') && mId && !fetchedIds.has(mId);
            });

            return [...merged, ...extras, ...pendingTempMsgs];
          });
          logUserActivity(
            'CHAT',
            `Loaded ${response.data.length} messages from MongoDB for "${contactName}"`,
          );
          if (AppState.currentState === 'active') {
            markMessagesSeen(contactId);
          }
        } else {
          const errorMsg = response.message || 'Failed to load chat history';
          setHistoryError(errorMsg);
          logUserActivity('ERROR', `Chat history fetch error: ${errorMsg}`);
        }
      })
      .catch((err: unknown) => {
        if (isCancelled) return;
        const errorMsg =
          err instanceof Error ? err.message : 'Error loading chat history';
        setHistoryError(errorMsg);
        logUserActivity('ERROR', 'Chat history fetch threw exception', {
          error: errorMsg,
        });
      })
      .finally(() => {
        if (!isCancelled) {
          setIsLoadingHistory(false);
          setTimeout(() => {
            scrollViewRef.current?.scrollToEnd({ animated: false });
            isInitialLoadRef.current = false;
          }, 100);
        }
      });

    return () => {
      isCancelled = true;
    };
  }, [contactId, contactName, token]);

  const handleRetryHistory = () => {
    if (!contactId) return;

    setIsLoadingHistory(true);
    setHistoryError('');

    fetchChatHistory(contactId, token)
      .then((response) => {
        if (response.success && Array.isArray(response.data)) {
          setMessages(response.data);
          markMessagesSeen(contactId);
        } else {
          setHistoryError(response.message || 'Failed to load chat history');
        }
      })
      .catch((err: unknown) => {
        setHistoryError(
          err instanceof Error ? err.message : 'Error loading chat history',
        );
      })
      .finally(() => {
        setIsLoadingHistory(false);
        setTimeout(() => {
          scrollViewRef.current?.scrollToEnd({ animated: true });
        }, 100);
      });
  };

  useEffect(() => {
    if (!contactId) return;

    let isMounted = true;

    fetchUserStatus(contactId, token)
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data) {
          setIsContactOnline(Boolean(res.data.isOnline));
          setContactLastSeen(res.data.lastSeen);
          setContactProfileOverride({
            forId: contactId,
            avatarUrl: res.data.avatarUrl,
            about: res.data.about,
            displayName: res.data.fullName || res.data.name,
            handle: res.data.username,
          });
        }
      })
      .catch((err: unknown) => {
        console.warn(
          'Failed to fetch initial contact status:',
          err instanceof Error ? err.message : err,
        );
      });

    requestUserStatus(contactId);

    const unsubscribeStatus = onUserStatus((statusData) => {
      if (!isMounted) return;
      if (statusData.userId === contactId) {
        logUserActivity(
          'SOCKET',
          `Contact status updated: "${contactName}" is now ${statusData.isOnline ? 'Online' : 'Offline'}`,
          statusData,
        );
        setIsContactOnline(Boolean(statusData.isOnline));
        setContactLastSeen(statusData.lastSeen ?? null);
        if (
          statusData.avatarUrl !== undefined ||
          statusData.about !== undefined ||
          statusData.fullName ||
          statusData.name
        ) {
          setContactProfileOverride((prev) => ({
            forId: contactId,
            avatarUrl:
              statusData.avatarUrl !== undefined
                ? statusData.avatarUrl
                : prev?.forId === contactId
                  ? prev.avatarUrl
                  : undefined,
            about:
              statusData.about !== undefined
                ? statusData.about
                : prev?.forId === contactId
                  ? prev.about
                  : undefined,
            displayName:
              statusData.fullName ||
              statusData.name ||
              (prev?.forId === contactId ? prev.displayName : undefined),
            handle: prev?.forId === contactId ? prev.handle : undefined,
          }));
        }
      }
    });

    const unsubscribeProfile = onUserProfileUpdated((profile) => {
      if (!isMounted) return;
      if (profile.userId === contactId) {
        setContactProfileOverride((prev) => ({
          forId: contactId,
          displayName: profile.fullName || profile.name,
          avatarUrl: profile.avatarUrl,
          about: profile.about,
          handle: prev?.forId === contactId ? prev.handle : undefined,
        }));
        setIsContactOnline(Boolean(profile.isOnline));
        setContactLastSeen(profile.lastSeen);
      }
    });

    const unsubscribeConnect = onSocketConnect(() => {
      if (isMounted) {
        requestUserStatus(contactId);
        if (isScreenFocusedRef.current && AppState.currentState === 'active') {
          markMessagesSeen(contactId);
        }
        fetchUserStatus(contactId, token)
          .then((res) => {
            if (!isMounted) return;
            if (res.success && res.data) {
              setIsContactOnline(Boolean(res.data.isOnline));
              setContactLastSeen(res.data.lastSeen);
            }
          })
          .catch(() => { });
      }
    });

    return () => {
      isMounted = false;
      unsubscribeStatus();
      unsubscribeProfile();
      unsubscribeConnect();
    };
  }, [contactId, contactName, token]);

  const setActiveChatUserId = useChatStore((state) => state.setActiveChatUserId);

  useFocusEffect(
    useCallback(() => {
      isScreenFocusedRef.current = true;
      setActiveChatUserId(contactId || null);
      if (contactId && AppState.currentState === 'active') {
        markMessagesSeen(contactId);
      }
      return () => {
        isScreenFocusedRef.current = false;
        setActiveChatUserId(null);
      };
    }, [contactId, setActiveChatUserId]),
  );

  // Mark incoming messages seen when returning from background/lock screen while viewing this chat
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (
        nextState === 'active' &&
        isScreenFocusedRef.current &&
        contactId
      ) {
        logUserActivity('CHAT', `[TICK] App resumed in active chat (${contactId}); marking unread seen`);
        markMessagesSeen(contactId);
      }
    });
    return () => subscription.remove();
  }, [contactId]);

  useEffect(() => {
    logUserActivity('NAV', `Opened Chat screen with "${contactName}"`, {
      currentUserId: currentUserId || 'UNAVAILABLE',
      contactId,
      contactName,
      contactEmail,
    });

    connectSocket(token || undefined);

    const unsubscribe = onReceiveMessage((message) => {
      if (message.senderId === currentUserId) {
        return;
      }

      if (message.senderId !== contactId) {
        logUserActivity(
          'CHAT',
          'Incoming message ignored: sender is not current contact',
          {
            senderId: message.senderId,
            openContactId: contactId,
          },
        );
        return;
      }

      logUserActivity('CHAT', `Received incoming message from "${contactName}"`, {
        from: message.senderId,
        recipient: message.receiverId || message.recipientId,
        text: message.text,
        createdAt: message.createdAt,
      });

      const msgId = message._id || message.id;
      if (msgId) {
        notifyMessageDelivered(msgId);
      }

      const isActivelyViewing =
        AppState.currentState === 'active' && isScreenFocusedRef.current;

      if (isActivelyViewing) {
        markMessagesSeen(contactId, msgId);
      } else {
        logUserActivity(
          'CHAT',
          `[TICK] Incoming message kept as "delivered" (appState=${AppState.currentState}, focused=${isScreenFocusedRef.current})`,
          { msgId, contactId },
        );
      }

      setMessages((previousMessages) => {
        if (isDuplicateMessage(previousMessages, message)) {
          return previousMessages;
        }
        return [
          ...previousMessages,
          { ...message, status: isActivelyViewing ? 'seen' : 'delivered' },
        ];
      });

      scrollToBottom(true);
    });

    const unsubscribeStatusUpdate = onMessageStatusUpdate((update) => {
      if (update.messageId) {
        pendingStatusByIdRef.current[update.messageId] = pickHigherStatus(
          pendingStatusByIdRef.current[update.messageId],
          update.status,
        );
      }
      if (Array.isArray(update.messageIds)) {
        for (const id of update.messageIds) {
          pendingStatusByIdRef.current[id] = pickHigherStatus(
            pendingStatusByIdRef.current[id],
            update.status,
          );
        }
      }

      setMessages((previousMessages) =>
        previousMessages.map((msg) => {
          const mId = msg._id || msg.id || '';
          if (msg.senderId !== currentUserId) return msg;
          if (!mId || mId.startsWith('temp-') || msg.isUploading) return msg;
          if (msg.status === 'seen') return msg;
          if (msg.status === 'delivered' && update.status === 'sent') return msg;

          if (update.messageId && mId === update.messageId) {
            return { ...msg, status: pickHigherStatus(msg.status, update.status) };
          }

          if (update.messageIds && update.messageIds.includes(mId)) {
            return { ...msg, status: pickHigherStatus(msg.status, update.status) };
          }

          if (
            update.status === 'seen' &&
            !update.messageId &&
            (!update.messageIds || update.messageIds.length === 0) &&
            update.receiverId === contactId
          ) {
            return { ...msg, status: 'seen' };
          }

          return msg;
        }),
      );
    });

    const unsubscribeMessageSent = onMessageSent((savedMsg) => {
      const savedRealId = savedMsg._id || savedMsg.id || '';
      const bufferedStatus = savedRealId
        ? pendingStatusByIdRef.current[savedRealId]
        : undefined;

      setMessages((previousMessages) =>
        previousMessages.map((m) => {
          const matchesTempId =
            savedMsg.clientTempId &&
            (m.id === savedMsg.clientTempId || m._id === savedMsg.clientTempId);
          const matchesFallback =
            (m.id?.startsWith('temp-') || m._id?.startsWith('temp-')) &&
            m.text === savedMsg.text &&
            (m.messageType || 'text') === (savedMsg.messageType || 'text') &&
            m.senderId === savedMsg.senderId &&
            m.receiverId === savedMsg.receiverId;

          if (matchesTempId || matchesFallback) {
            const preservedStatus = pickHigherStatus(
              pickHigherStatus(m.status, savedMsg.status || 'sent'),
              bufferedStatus,
            );
            logUserActivity('CHAT', `[TICK] Message confirmed by server -> status="${preservedStatus}"`, {
              tempId: m.id,
              realId: savedRealId,
            });
            return {
              ...m,
              ...savedMsg,
              _id: savedRealId,
              id: savedRealId,
              status: preservedStatus,
              isUploading: false,
            };
          }
          return m;
        }),
      );
    });

    const unsubscribeDeleted = onMessageDeleted((event) => {
      if (event.deleteType === 'for_me') {
        if (event.userId === currentUserId) {
          setMessages((prev) =>
            prev.filter(
              (m) => m._id !== event.messageId && m.id !== event.messageId,
            ),
          );
        }
        return;
      }

      if (event.deleteType === 'for_everyone') {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === event.messageId || m.id === event.messageId
              ? {
                ...m,
                isDeletedForEveryone: true,
                text: '',
                mediaUrl: null,
                fileName: null,
                fileSize: null,
                mimeType: null,
                audioDuration: null,
                waveform: undefined,
                replyTo: null,
                reactions: [],
              }
              : m,
          ),
        );
      }
    });

    const unsubscribeReaction = onMessageReactionUpdated((event) => {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === event.messageId || m.id === event.messageId
            ? { ...m, reactions: event.reactions }
            : m,
        ),
      );
    });

    const unsubscribeError = onMessageError((err) => {
      logUserActivity('ERROR', 'Chat message failed to save/send', err);
      console.warn('Message error from server:', err.message);
      if (err.clientTempId) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === err.clientTempId || m._id === err.clientTempId
              ? { ...m, isUploading: false, uploadFailed: true }
              : m,
          ),
        );
      }
    });

    const unsubscribeTyping = onUserTyping((typingData) => {
      if (typingData.senderId === contactId) {
        setIsContactTyping(typingData.isTyping);
      }
    });

    return () => {
      logUserActivity('NAV', `Closed Chat screen with "${contactName}"`);
      unsubscribe();
      unsubscribeStatusUpdate();
      unsubscribeMessageSent();
      unsubscribeDeleted();
      unsubscribeReaction();
      unsubscribeError();
      unsubscribeTyping();
    };
  }, [
    contactId,
    contactName,
    contactEmail,
    currentUserId,
    token,
    scrollToBottom,
  ]);

  const handleBack = useCallback(() => {
    logUserActivity(
      'INTERACTION',
      `User clicked back from chat with "${contactName}"`,
    );
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [contactName, router]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        logUserActivity(
          'INTERACTION',
          'User pressed Android Hardware Back button in Chat',
        );
        handleBack();
        return true;
      },
    );

    return () => subscription.remove();
  }, [handleBack]);

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      if (isTypingEmittedRef.current && contactId) {
        sendTypingStop(contactId);
      }
    };
  }, [contactId]);

  const handleTextChange = (text: string) => {
    setMessageText(text);

    if (!contactId) return;

    if (text.trim().length > 0) {
      if (!isTypingEmittedRef.current) {
        isTypingEmittedRef.current = true;
        sendTypingStart(contactId);
      }

      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      typingTimeoutRef.current = setTimeout(() => {
        if (isTypingEmittedRef.current) {
          isTypingEmittedRef.current = false;
          sendTypingStop(contactId);
        }
      }, 2500);
    } else {
      if (isTypingEmittedRef.current) {
        isTypingEmittedRef.current = false;
        sendTypingStop(contactId);
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    }
  };

  const buildReplyMetadata = useCallback(
    (msg: ChatMessage): ReplyToMetadata => {
      const msgId = msg._id || msg.id || '';
      return {
        messageId: msgId,
        senderId: msg.senderId,
        senderName: msg.senderId === currentUserId ? 'You' : contactName,
        text: msg.text || '',
        messageType: msg.messageType || 'text',
      };
    },
    [contactName, currentUserId],
  );

  const handleStartReply = useCallback(
    (msg: ChatMessage) => {
      if (msg.isDeletedForEveryone || msg.isUploading) return;
      setReplyingTo(buildReplyMetadata(msg));
    },
    [buildReplyMetadata],
  );

  const handleScrollToMessage = useCallback(
    (targetMessageId: string) => {
      const yPos = messagePositionsRef.current[targetMessageId];
      if (typeof yPos === 'number') {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, yPos - 24),
          animated: true,
        });
        setHighlightedMsgId(targetMessageId);
        setTimeout(() => {
          setHighlightedMsgId((prev) =>
            prev === targetMessageId ? null : prev,
          );
        }, 1200);
      } else {
        showToast('Original message is not in current view');
      }
    },
    [showToast],
  );

  const handleReactMessage = useCallback(
    (targetMsg: ChatMessage, emoji: string) => {
      const msgId = targetMsg._id || targetMsg.id;
      if (
        !msgId ||
        msgId.startsWith('temp-') ||
        targetMsg.isDeletedForEveryone
      )
        return;

      setMessages((prev) =>
        prev.map((m) => {
          if (m._id !== msgId && m.id !== msgId) return m;
          const current = Array.isArray(m.reactions) ? [...m.reactions] : [];
          const idx = current.findIndex((r) => r.userId === currentUserId);
          if (idx !== -1) {
            if (current[idx].emoji === emoji) {
              current.splice(idx, 1);
            } else {
              current[idx] = { userId: currentUserId, emoji };
            }
          } else {
            current.push({ userId: currentUserId, emoji });
          }
          return { ...m, reactions: current };
        }),
      );

      reactToMessageSocket(msgId, emoji);
    },
    [currentUserId],
  );

  const handleCopyMessage = useCallback(
    async (msg: ChatMessage) => {
      if (!msg.text?.trim()) return;
      await Clipboard.setStringAsync(msg.text);
      showToast('Copied to clipboard');
    },
    [showToast],
  );

  const handleDeleteMessage = useCallback(
    (msg: ChatMessage, deleteType: 'for_me' | 'for_everyone') => {
      const msgId = msg._id || msg.id;
      if (!msgId) return;

      if (msgId.startsWith('temp-')) {
        setMessages((prev) =>
          prev.filter((m) => m._id !== msgId && m.id !== msgId),
        );
        return;
      }

      if (deleteType === 'for_me') {
        setMessages((prev) =>
          prev.filter((m) => m._id !== msgId && m.id !== msgId),
        );
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === msgId || m.id === msgId
              ? {
                ...m,
                isDeletedForEveryone: true,
                text: '',
                mediaUrl: null,
                fileName: null,
                fileSize: null,
                mimeType: null,
                audioDuration: null,
                waveform: undefined,
                replyTo: null,
                reactions: [],
              }
              : m,
          ),
        );
      }

      deleteMessageSocket(msgId, deleteType);
    },
    [],
  );

  const handleConfirmForward = useCallback(
    (targets: UserItem[], originalMsg: ChatMessage) => {
      if (!currentUserId || targets.length === 0) return;

      for (const target of targets) {
        const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const forwardedPayload: ChatMessage = {
          _id: tempId,
          id: tempId,
          clientTempId: tempId,
          text: originalMsg.text || '',
          messageType: originalMsg.messageType || 'text',
          mediaUrl: originalMsg.mediaUrl || null,
          fileName: originalMsg.fileName || null,
          fileSize: originalMsg.fileSize ?? null,
          mimeType: originalMsg.mimeType || null,
          audioDuration: originalMsg.audioDuration ?? null,
          waveform: originalMsg.waveform,
          isForwarded: true,
          senderId: currentUserId,
          receiverId: target._id,
          recipientId: target._id,
          status: 'sent',
          createdAt: new Date().toISOString(),
        };

        sendMessage(forwardedPayload);
        restoreHiddenChat(target._id);

        if (target._id === contactId) {
          setMessages((prev) => [...prev, forwardedPayload]);
          scrollToBottom(true);
        }
      }

      showToast(
        targets.length === 1
          ? `Forwarded to ${targets[0].name}`
          : `Forwarded to ${targets.length} chats`,
      );
    },
    [contactId, currentUserId, restoreHiddenChat, scrollToBottom, showToast],
  );

  const handlePickFromCamera = async () => {
    setIsAttachmentSheetVisible(false);
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission',
          'Please allow camera access to take photos.',
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        setPendingMedia({
          kind: 'image',
          uri: asset.uri,
          name: asset.fileName || `photo-${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          size: asset.fileSize,
          webFile: (asset as { file?: unknown }).file,
        });
      }
    } catch (err: unknown) {
      Alert.alert(
        'Camera Error',
        err instanceof Error ? err.message : 'Unable to open camera.',
      );
    }
  };

  const handlePickFromGallery = async () => {
    setIsAttachmentSheetVisible(false);
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photos Permission',
          'Please allow photo library access to pick images.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const isVideo =
          asset.type === 'video' ||
          Boolean(asset.mimeType?.toLowerCase().startsWith('video/'));
        setPendingMedia({
          kind: isVideo ? 'file' : 'image',
          uri: asset.uri,
          name:
            asset.fileName ||
            (isVideo ? `video-${Date.now()}.mp4` : `image-${Date.now()}.jpg`),
          mimeType: asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'),
          size: asset.fileSize,
          webFile: (asset as { file?: unknown }).file,
        });
      }
    } catch (err: unknown) {
      Alert.alert(
        'Gallery Error',
        err instanceof Error ? err.message : 'Unable to open photo library.',
      );
    }
  };

  const handlePickDocument = async () => {
    setIsAttachmentSheetVisible(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: '*/*',
      });

      if (!result.canceled && result.assets?.[0]) {
        const asset = result.assets[0];
        const isImageDoc = asset.mimeType?.startsWith('image/');
        setPendingMedia({
          kind: isImageDoc ? 'image' : 'file',
          uri: asset.uri,
          name: asset.name || `file-${Date.now()}`,
          mimeType: asset.mimeType || 'application/octet-stream',
          size: asset.size,
          webFile: asset.file,
        });
      }
    } catch (err: unknown) {
      Alert.alert(
        'File Error',
        err instanceof Error ? err.message : 'Unable to pick document.',
      );
    }
  };

  const handleSendPendingMedia = async (
    attachment: PendingMediaAttachment,
    caption: string,
  ) => {
    setPendingMedia(null);
    if (!currentUserId || !contactId) return;

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const activeReply = replyingTo;
    setReplyingTo(null);

    const optimisticMsg: ChatMessage = {
      _id: tempId,
      id: tempId,
      clientTempId: tempId,
      text: caption,
      messageType: attachment.kind,
      mediaUrl: attachment.uri,
      fileName: attachment.name,
      fileSize: attachment.size ?? null,
      mimeType: attachment.mimeType,
      replyTo: activeReply,
      isUploading: true,
      senderId: currentUserId,
      receiverId: contactId,
      recipientId: contactId,
      status: 'sent',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    scrollToBottom(true);

    const uploadRes = await uploadMediaFile(
      {
        uri: attachment.uri,
        name: attachment.name,
        mimeType: attachment.mimeType,
        webFile: attachment.webFile,
      },
      token,
    );

    if (!uploadRes.success || !uploadRes.data?.mediaUrl) {
      setMessages((prev) =>
        prev.map((m) =>
          m._id === tempId ? { ...m, isUploading: false, uploadFailed: true } : m,
        ),
      );
      showToast(uploadRes.message || 'Failed to upload attachment');
      return;
    }

    const uploadedData = uploadRes.data;
    logUserActivity('API', 'Media upload completed; waiting for message save confirmation', {
      clientTempId: tempId,
      fileName: uploadedData.fileName,
      fileSize: uploadedData.fileSize,
      mimeType: uploadedData.mimeType,
      mediaUrl: uploadedData.mediaUrl,
    });
    setMessages((prev) =>
      prev.map((m) =>
        m._id === tempId
          ? {
            ...m,
            mediaUrl: uploadedData.mediaUrl,
            fileName: uploadedData.fileName,
            fileSize: uploadedData.fileSize,
            mimeType: uploadedData.mimeType,
            isUploading: true,
          }
          : m,
      ),
    );

    sendMessage({
      ...optimisticMsg,
      mediaUrl: uploadedData.mediaUrl,
      fileName: uploadedData.fileName,
      fileSize: uploadedData.fileSize,
      mimeType: uploadedData.mimeType,
      isUploading: true,
    });
    restoreHiddenChat(contactId);
  };

  const startVoiceRecording = useCallback(async () => {
    if (!currentUserId || !contactId || isRecordingActiveRef.current) return;

    try {
      const currentPerm = await AudioModule.getRecordingPermissionsAsync();
      if (!currentPerm.granted) {
        const reqPerm = await AudioModule.requestRecordingPermissionsAsync();
        if (reqPerm.granted) {
          showToast('Microphone enabled — press & hold to record');
        } else {
          Alert.alert(
            'Microphone Permission',
            'Microphone access is required to record voice messages.',
          );
        }
        return;
      }

      if (!isPressActiveRef.current) return;

      await setAudioModeAsync({
        playsInSilentMode: true,
        allowsRecording: true,
      });

      if (!isPressActiveRef.current) {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });
        return;
      }

      waveformSamplesRef.current = [];
      recorderDurationRef.current = 0;
      setLiveWaveform([]);
      setIsSlideCancelling(false);
      isCancelSlideRef.current = false;

      await audioRecorder.prepareToRecordAsync();
      if (!isPressActiveRef.current) {
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });
        return;
      }

      isRecordingActiveRef.current = true;
      recordingStartTimeRef.current = Date.now();
      setIsRecordingUI(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => { });
      audioRecorder.record();
    } catch (err: unknown) {
      isRecordingActiveRef.current = false;
      setIsRecordingUI(false);
      showToast(
        err instanceof Error ? err.message : 'Could not start recording',
      );
    }
  }, [audioRecorder, contactId, currentUserId, showToast]);

  const finishVoiceRecording = useCallback(
    async (cancelled: boolean) => {
      const wasRecording = isRecordingActiveRef.current;
      isRecordingActiveRef.current = false;
      setIsRecordingUI(false);
      setIsSlideCancelling(false);

      if (!wasRecording) {
        return;
      }

      const elapsedSec = Math.max(
        recorderDurationRef.current / 1000,
        (Date.now() - recordingStartTimeRef.current) / 1000,
      );

      try {
        await audioRecorder.stop();
        await setAudioModeAsync({
          playsInSilentMode: true,
          allowsRecording: false,
        });
      } catch {
        // Ignore stop error if already stopped
      }

      const recordedUri = audioRecorder.uri;

      if (cancelled) {
        showToast('Voice recording cancelled');
        return;
      }

      if (elapsedSec < 0.6 || !recordedUri) {
        showToast('Hold to record a voice message');
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => { },
      );

      const rawSamples = waveformSamplesRef.current;
      const sampledWaveform =
        rawSamples.length > 0
          ? Array.from({ length: 26 }, (_, i) => {
            const idx = Math.floor((i / 26) * rawSamples.length);
            return Number(
              (rawSamples[Math.min(idx, rawSamples.length - 1)] || 0.3).toFixed(
                2,
              ),
            );
          })
          : undefined;

      const nowMs = Date.now();
      const tempId = `temp-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
      const activeReply = replyingTo;
      setReplyingTo(null);

      const ext = Platform.OS === 'web' ? 'webm' : 'm4a';
      const mimeType = Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
      const fileName = `voice-${nowMs}.${ext}`;

      const optimisticAudioMsg: ChatMessage = {
        _id: tempId,
        id: tempId,
        clientTempId: tempId,
        text: '',
        messageType: 'audio',
        mediaUrl: recordedUri,
        fileName,
        mimeType,
        audioDuration: Number(elapsedSec.toFixed(1)),
        waveform: sampledWaveform,
        replyTo: activeReply,
        isUploading: true,
        senderId: currentUserId,
        receiverId: contactId,
        recipientId: contactId,
        status: 'sent',
        createdAt: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, optimisticAudioMsg]);
      scrollToBottom(true);

      const uploadRes = await uploadMediaFile(
        {
          uri: recordedUri,
          name: fileName,
          mimeType,
        },
        token,
      );

      if (!uploadRes.success || !uploadRes.data?.mediaUrl) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === tempId ? { ...m, isUploading: false, uploadFailed: true } : m,
          ),
        );
        showToast(uploadRes.message || 'Failed to send voice note');
        return;
      }

      const uploaded = uploadRes.data;
      logUserActivity('API', 'Voice note upload completed; waiting for message save confirmation', {
        clientTempId: tempId,
        fileName: optimisticAudioMsg.fileName,
        fileSize: uploaded.fileSize,
        mimeType: optimisticAudioMsg.mimeType,
        mediaUrl: uploaded.mediaUrl,
      });
      setMessages((prev) =>
        prev.map((m) =>
          m._id === tempId
            ? {
              ...m,
              mediaUrl: uploaded.mediaUrl,
              fileSize: uploaded.fileSize,
              isUploading: true,
            }
            : m,
        ),
      );

      sendMessage({
        ...optimisticAudioMsg,
        mediaUrl: uploaded.mediaUrl,
        fileSize: uploaded.fileSize,
        isUploading: true,
      });
      restoreHiddenChat(contactId);
    },
    [
      audioRecorder,
      contactId,
      currentUserId,
      replyingTo,
      restoreHiddenChat,
      scrollToBottom,
      showToast,
      token,
    ],
  );

  const voiceHandlersRef = useRef({
    startVoiceRecording,
    finishVoiceRecording,
  });
  useEffect(() => {
    voiceHandlersRef.current = { startVoiceRecording, finishVoiceRecording };
  }, [startVoiceRecording, finishVoiceRecording]);

  const [micPanHandlers, setMicPanHandlers] = useState<GestureResponderHandlers>(
    {},
  );

  useEffect(() => {
    const responder = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        isPressActiveRef.current = true;
        voiceHandlersRef.current.startVoiceRecording();
      },
      onPanResponderMove: (_evt, gestureState) => {
        const shouldCancel = gestureState.dx < -70;
        if (shouldCancel !== isCancelSlideRef.current) {
          isCancelSlideRef.current = shouldCancel;
          setIsSlideCancelling(shouldCancel);
          if (shouldCancel) {
            Haptics.selectionAsync().catch(() => { });
          }
        }
      },
      onPanResponderRelease: () => {
        isPressActiveRef.current = false;
        voiceHandlersRef.current.finishVoiceRecording(isCancelSlideRef.current);
      },
      onPanResponderTerminate: () => {
        isPressActiveRef.current = false;
        voiceHandlersRef.current.finishVoiceRecording(true);
      },
    });
    setMicPanHandlers(responder.panHandlers);
  }, []);

  const handleSendMessage = () => {
    const trimmedMessage = messageText.trim();

    if (!trimmedMessage) {
      logUserActivity('INTERACTION', 'Send button ignored: message is empty');
      return;
    }

    if (!currentUserId) {
      logUserActivity(
        'ERROR',
        'Send button ignored: current user ID is unavailable',
        { contactId, contactName },
      );
      console.warn('Sender ID is unavailable. Cannot send message.');
      return;
    }

    if (isTypingEmittedRef.current && contactId) {
      isTypingEmittedRef.current = false;
      sendTypingStop(contactId);
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });

    logUserActivity('CHAT', `User sent message to "${contactName}"`, {
      to: contactName,
      contactId,
      senderId: currentUserId,
      text: trimmedMessage,
    });

    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const activeReply = replyingTo;
    const newMessage: ChatMessage = {
      _id: tempId,
      id: tempId,
      clientTempId: tempId,
      text: trimmedMessage,
      messageType: 'text',
      replyTo: activeReply,
      senderId: currentUserId,
      receiverId: contactId,
      recipientId: contactId,
      status: 'sent',
      createdAt: new Date().toISOString(),
    };

    sendMessage(newMessage);
    if (contactId) {
      restoreHiddenChat(contactId);
    }
    setMessages((previousMessages) => [...previousMessages, newMessage]);

    setMessageText('');
    setReplyingTo(null);
    setIsEmojiTrayVisible(false);
    scrollToBottom(true);
  };

  const recordingSeconds = Math.floor(
    (recorderState.isRecording ? recorderState.durationMillis : 0) / 1000,
  );
  const recordingTimerText = `${Math.floor(recordingSeconds / 60)}:${recordingSeconds % 60 < 10 ? '0' : ''
    }${recordingSeconds % 60}`;

  const isPinned = Boolean(contactId && pinnedIds.includes(contactId));
  const isFav = Boolean(contactId && favoriteIds.includes(contactId));

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.secondary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground variant="chat" />

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Clean Commercial Chat Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.bg.secondary,
              borderBottomColor: colors.border.subtle,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 2,
              gap: spacing.sm + 2,
            },
          ]}
        >
          <IconButton
            icon={<ChevronLeft size={21} color={colors.icon.primary} />}
            size={38}
            onPress={handleBack}
            accessibilityLabel="Back to chats"
          />

          <Pressable
            onPress={() => setIsContactInfoVisible(true)}
            style={({ pressed }) => [
              styles.headerProfileTrigger,
              { gap: spacing.sm + 2 },
              pressed && styles.pressed,
            ]}
            accessibilityLabel="View contact info"
          >
            <Avatar
              name={contactName}
              avatarUrl={contactAvatar}
              size={40}
              isOnline={isContactOnline}
            />

            <View style={styles.headerInfo}>
              <Text
                style={[typography.bodySemiBold, { color: colors.text.primary }]}
                numberOfLines={1}
              >
                {contactName}
              </Text>
              <View style={[styles.statusRow, { gap: spacing.xs + 1 }]}>
                {isContactTyping || isContactOnline ? (
                  <Animated.View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor: isContactTyping
                          ? colors.accent.primary
                          : colors.accent.bright,
                      },
                      statusDotStyle,
                    ]}
                  />
                ) : null}
                <Text
                  style={[
                    typography.micro,
                    {
                      color: isContactTyping
                        ? colors.accent.primary
                        : isContactOnline
                          ? colors.accent.secondary
                          : colors.text.secondary,
                      fontWeight: isContactTyping || isContactOnline ? '600' : '500',
                    },
                  ]}
                  numberOfLines={1}
                >
                  {isContactTyping
                    ? 'typing...'
                    : isContactOnline
                      ? 'online'
                      : formatLastSeen(contactLastSeen)}
                </Text>
              </View>
            </View>
          </Pressable>

          <View style={[styles.headerActions, { gap: spacing.xs + 2 }]}>
            <IconButton
              icon={<Video size={17} color={colors.icon.primary} />}
              size={36}
              onPress={() => {
                if (!contactId) return;
                startOutgoingCall(
                  {
                    id: contactId,
                    fullName: contactName,
                    name: contactName,
                    userId: contactHandle,
                    avatarUrl: contactAvatar,
                  },
                  'video',
                );
              }}
              accessibilityLabel="Video call"
            />
            <IconButton
              icon={<Phone size={17} color={colors.icon.primary} />}
              size={36}
              onPress={() => {
                if (!contactId) return;
                startOutgoingCall(
                  {
                    id: contactId,
                    fullName: contactName,
                    name: contactName,
                    userId: contactHandle,
                    avatarUrl: contactAvatar,
                  },
                  'voice',
                );
              }}
              accessibilityLabel="Voice call"
            />
            <IconButton
              icon={<MoreVertical size={17} color={colors.icon.primary} />}
              size={36}
              onPress={() => setIsMoreMenuVisible(true)}
              accessibilityLabel="More options"
            />
          </View>
        </View>

        {toastText ? (
          <Animated.View
            entering={FadeIn.duration(150)}
            style={[
              styles.toastBanner,
              shadows.soft,
              {
                backgroundColor: colors.bg.glassStrong,
                borderColor: colors.border.medium,
                borderRadius: radius.full,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.sm,
              },
            ]}
            pointerEvents="none"
          >
            <Text style={[typography.caption, { color: colors.text.primary }]}>
              {toastText}
            </Text>
          </Animated.View>
        ) : null}

        <ScrollView
          ref={scrollViewRef}
          style={styles.chatArea}
          contentContainerStyle={[
            styles.chatContent,
            {
              paddingHorizontal: spacing.md,
              paddingTop: spacing.md,
              paddingBottom: spacing.lg,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onLayout={() => {
            if (isKeyboardVisible) {
              scrollViewRef.current?.scrollToEnd({ animated: false });
            }
          }}
          onContentSizeChange={() => {
            if (isInitialLoadRef.current) {
              scrollViewRef.current?.scrollToEnd({ animated: false });
            }
          }}
        >
          <View
            style={[
              styles.encryptionCard,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderWidth: StyleSheet.hairlineWidth,
                borderRadius: radius.full,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.xs + 1,
                marginBottom: spacing.md,
              },
            ]}
          >
            <Text
              style={[
                typography.micro,
                { color: colors.text.secondary, textAlign: 'center' },
              ]}
            >
              Real-time Socket.IO session
            </Text>
          </View>

          {isLoadingHistory && (
            <View style={{ paddingVertical: spacing.md }}>
              <SkeletonShimmer rows={5} />
            </View>
          )}

          {!isLoadingHistory && Boolean(historyError) && (
            <View
              style={[
                styles.errorContainer,
                {
                  backgroundColor: colors.status.errorSoft,
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                  borderRadius: radius.lg,
                  padding: spacing.lg,
                  marginBottom: spacing.lg,
                  gap: spacing.md,
                },
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  { color: colors.status.error, textAlign: 'center' },
                ]}
              >
                {historyError}
              </Text>
              <GradientButton label="Retry" compact onPress={handleRetryHistory} />
            </View>
          )}

          {!isLoadingHistory && !historyError && messages.length === 0 && (
            <View
              style={[
                styles.placeholderCard,
                {
                  backgroundColor: colors.bg.secondary,
                  borderColor: colors.border.subtle,
                  borderRadius: radius.xl,
                  padding: spacing.xl,
                },
              ]}
            >
              <View
                style={[
                  styles.emptyIconCircle,
                  {
                    backgroundColor: colors.accent.primarySoft,
                    borderRadius: radius.full,
                    marginBottom: spacing.md,
                  },
                ]}
              >
                <Sparkles size={26} color={colors.icon.accent} />
              </View>
              <Text
                style={[
                  typography.h2,
                  {
                    color: colors.text.primary,
                    marginBottom: spacing.xs,
                    textAlign: 'center',
                  },
                ]}
              >
                Say hello to {contactName}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.secondary, textAlign: 'center' },
                ]}
              >
                Send a message, photo, video, document, or voice note to start your conversation.
              </Text>
            </View>
          )}

          {!isLoadingHistory &&
            messages.map((message, index) => {
              const isMine = Boolean(
                currentUserId && message.senderId === currentUserId,
              );
              const msgId =
                message._id || message.id || `${message.createdAt}-${index}`;
              const currentDateKey = new Date(message.createdAt).toDateString();
              const prevDateKey =
                index > 0
                  ? new Date(messages[index - 1].createdAt).toDateString()
                  : null;
              const dateSeparator =
                currentDateKey !== prevDateKey
                  ? formatDateSeparatorLabel(message.createdAt)
                  : '';

              return (
                <View
                  key={msgId}
                  onLayout={(e) => {
                    messagePositionsRef.current[msgId] = e.nativeEvent.layout.y;
                  }}
                >
                  {dateSeparator ? (
                    <View style={styles.dateSeparatorWrap}>
                      <View
                        style={[
                          styles.dateSeparatorPill,
                          {
                            backgroundColor: colors.bg.secondary,
                            borderColor: colors.border.subtle,
                            borderRadius: radius.full,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.xs,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            typography.micro,
                            {
                              color: colors.text.secondary,
                              fontWeight: '600',
                            },
                          ]}
                        >
                          {dateSeparator}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                  <SwipeableMessage
                    enabled={
                      !message.isDeletedForEveryone && !message.isUploading
                    }
                    onSwipeReply={() => handleStartReply(message)}
                  >
                    <MessageBubble
                      message={message}
                      isMine={isMine}
                      currentUserId={currentUserId}
                      contactName={contactName}
                      activeAudioId={activeAudioId}
                      onStartPlayAudio={(id) => setActiveAudioId(id)}
                      onLongPress={(msg) => setActionTargetMessage(msg)}
                      onOpenImage={(url) => setViewerImageUrl(url)}
                      onPressReplyQuote={handleScrollToMessage}
                      onReactionPress={handleReactMessage}
                      isHighlighted={highlightedMsgId === msgId}
                      index={index}
                    />
                  </SwipeableMessage>
                </View>
              );
            })}
        </ScrollView>

        {/* Bouncing 3-dot Typing Indicator above input */}
        {isContactTyping ? (
          <TypingIndicator contactName={contactName} />
        ) : null}

        {/* Quoted Reply Preview Banner above Input Bar */}
        {replyingTo ? (
          <View
            style={[
              styles.replyBanner,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                marginHorizontal: spacing.md,
                marginBottom: spacing.xs,
                borderRadius: radius.md,
              },
            ]}
          >
            <View
              style={[
                styles.replyBannerAccent,
                { backgroundColor: colors.accent.primary },
              ]}
            />
            <View
              style={[
                styles.replyBannerContent,
                { paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
              ]}
            >
              <Text
                style={[
                  typography.micro,
                  { color: colors.accent.primary, fontWeight: '700' },
                ]}
                numberOfLines={1}
              >
                Replying to {replyingTo.senderName}
              </Text>
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.secondary, marginTop: 1 },
                ]}
                numberOfLines={1}
              >
                {getMessagePreviewLabel({
                  messageType: replyingTo.messageType,
                  text: replyingTo.text,
                })}
              </Text>
            </View>
            <Pressable
              style={{ padding: spacing.sm }}
              onPress={() => setReplyingTo(null)}
            >
              <X size={18} color={colors.icon.secondary} />
            </Pressable>
          </View>
        ) : null}

        {/* Quick Emoji Tray */}
        {isEmojiTrayVisible && !isRecordingUI ? (
          <Animated.View
            entering={FadeIn.duration(140)}
            style={[
              styles.emojiTray,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                marginHorizontal: spacing.md,
                marginBottom: spacing.xs,
                borderRadius: radius.lg,
                paddingHorizontal: spacing.sm,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            {QUICK_INPUT_EMOJIS.map((em) => (
              <Pressable
                key={em}
                onPress={() => handleTextChange(`${messageText}${em}`)}
                style={({ pressed }) => [
                  styles.trayEmojiBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.trayEmojiText}>{em}</Text>
              </Pressable>
            ))}
          </Animated.View>
        ) : null}

        {/* Apple iOS WhatsApp Input Bar */}
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: isDark ? '#1C1C1E' : '#F6F6F6',
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: colors.border.subtle,
              paddingHorizontal: spacing.md,
              paddingTop: spacing.xs + 2,
              paddingBottom: isKeyboardVisible
                ? spacing.sm
                : Math.max(insets.bottom, spacing.sm + 2),
              gap: spacing.sm,
            },
          ]}
        >
          {isRecordingUI ? (
            <View
              style={[
                styles.recordingBar,
                shadows.soft,
                {
                  backgroundColor: colors.bg.glassStrong,
                  borderColor: isSlideCancelling
                    ? colors.status.error
                    : colors.accent.primary,
                  borderRadius: radius.xl,
                  paddingHorizontal: spacing.lg,
                  gap: spacing.sm,
                },
              ]}
            >
              <View
                style={[
                  styles.recordingDot,
                  { backgroundColor: colors.status.error },
                ]}
              />
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.text.primary, minWidth: 40 },
                ]}
              >
                {recordingTimerText}
              </Text>

              <View style={styles.liveWaveformRow}>
                {(liveWaveform.length > 0
                  ? liveWaveform
                  : [0.25, 0.4, 0.3]
                ).map((amp, i) => (
                  <View
                    key={i}
                    style={[
                      styles.liveWaveBar,
                      {
                        height: Math.max(4, Math.round(amp * 22)),
                        backgroundColor: colors.accent.secondary,
                      },
                    ]}
                  />
                ))}
              </View>

              <Text
                style={[
                  typography.micro,
                  {
                    color: isSlideCancelling
                      ? colors.status.error
                      : colors.text.secondary,
                    fontWeight: isSlideCancelling ? '700' : '600',
                  },
                ]}
              >
                {isSlideCancelling ? 'Release to cancel' : '◀ Slide to cancel'}
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.inputPill,
                {
                  backgroundColor: isDark ? '#2C2C2E' : '#FFFFFF',
                  borderColor: colors.border.subtle,
                  borderRadius: 22,
                  paddingLeft: spacing.sm,
                  paddingRight: spacing.sm,
                  paddingVertical: spacing.xs + 1,
                },
              ]}
            >
              <Pressable
                style={({ pressed }) => [
                  styles.inputIconBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => setIsEmojiTrayVisible((prev) => !prev)}
                accessibilityLabel="Insert emoji"
              >
                <Smile
                  size={21}
                  color={
                    isEmojiTrayVisible
                      ? colors.icon.accentSecondary
                      : colors.icon.secondary
                  }
                />
              </Pressable>

              <TextInput
                style={[
                  typography.body,
                  styles.textInput,
                  { color: colors.text.primary },
                ]}
                placeholder="Message"
                placeholderTextColor={colors.text.muted}
                value={messageText}
                onChangeText={handleTextChange}
                onFocus={() => {
                  setIsKeyboardVisible(true);
                  setIsEmojiTrayVisible(false);
                  scrollToBottom(true);
                }}
                onEndEditing={() => {
                  if (messageText.trim()) {
                    logUserActivity(
                      'INTERACTION',
                      'User finished typing message draft in Chat',
                      { length: messageText.length },
                    );
                  }
                }}
                multiline
                maxLength={2000}
              />

              <Pressable
                style={({ pressed }) => [
                  styles.inputIconBtn,
                  pressed && styles.pressed,
                ]}
                onPress={() => setIsAttachmentSheetVisible(true)}
                accessibilityLabel="Attach media or file"
              >
                <Paperclip size={20} color={colors.icon.secondary} />
              </Pressable>

              {!messageText.trim() ? (
                <Pressable
                  style={({ pressed }) => [
                    styles.inputIconBtn,
                    pressed && styles.pressed,
                  ]}
                  onPress={handlePickFromCamera}
                  accessibilityLabel="Take photo"
                >
                  <Camera size={20} color={colors.icon.secondary} />
                </Pressable>
              ) : null}
            </View>
          )}

          {messageText.trim().length > 0 && !isRecordingUI ? (
            <Animated.View entering={ZoomIn.duration(160)}>
              <Pressable
                style={({ pressed }) => [
                  shadows.soft,
                  { borderRadius: radius.full },
                  pressed && styles.pressed,
                ]}
                onPress={handleSendMessage}
                disabled={!currentUserId}
                accessibilityLabel="Send message"
              >
                <View
                  style={[
                    styles.sendButton,
                    {
                      borderRadius: radius.full,
                      backgroundColor: colors.accent.primary,
                    },
                    !currentUserId && { opacity: 0.5 },
                  ]}
                >
                  <Send size={19} color={colors.text.onAccent} />
                </View>
              </Pressable>
            </Animated.View>
          ) : (
            <View
              {...micPanHandlers}
              style={[
                shadows.soft,
                { borderRadius: radius.full },
                isRecordingUI && { transform: [{ scale: 1.12 }] },
              ]}
              accessibilityLabel="Hold to record voice message"
            >
              <View
                style={[
                  styles.sendButton,
                  {
                    borderRadius: radius.full,
                    backgroundColor:
                      isRecordingUI && isSlideCancelling
                        ? colors.status.error
                        : colors.accent.primary,
                  },
                ]}
              >
                {isSlideCancelling ? (
                  <Trash2 size={20} color={colors.text.onAccent} />
                ) : (
                  <Mic size={20} color={colors.text.onAccent} />
                )}
              </View>
            </View>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* More Options Modal (Pin / Favorite) */}
      <Modal
        visible={isMoreMenuVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsMoreMenuVisible(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setIsMoreMenuVisible(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[
              styles.attachmentSheet,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.medium,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.lg,
                paddingBottom: Math.max(insets.bottom, spacing.xl),
                gap: spacing.sm,
              },
            ]}
          >
            <Text
              style={[
                typography.h2,
                { color: colors.text.primary, marginBottom: spacing.sm },
              ]}
            >
              Conversation Options
            </Text>

            <Pressable
              style={[
                styles.moreRow,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}
              onPress={() => {
                setIsMoreMenuVisible(false);
                setIsContactInfoVisible(true);
              }}
            >
              <Info size={19} color={colors.icon.accentSecondary} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                Contact info
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.moreRow,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}
              onPress={() => {
                if (contactId) togglePin(contactId);
                setIsMoreMenuVisible(false);
              }}
            >
              <Pin size={19} color={colors.icon.accent} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                {isPinned ? 'Unpin conversation' : 'Pin conversation'}
              </Text>
            </Pressable>

            <Pressable
              style={[
                styles.moreRow,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.md,
                },
              ]}
              onPress={() => {
                if (contactId) toggleFavorite(contactId);
                setIsMoreMenuVisible(false);
              }}
            >
              <Star size={19} color={colors.status.warning} />
              <Text style={[typography.body, { color: colors.text.primary }]}>
                {isFav ? 'Remove from Favorites' : 'Add to Favorites'}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Attachment Picker Action Sheet */}
      <Modal
        visible={isAttachmentSheetVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAttachmentSheetVisible(false)}
      >
        <Pressable
          style={styles.sheetBackdrop}
          onPress={() => setIsAttachmentSheetVisible(false)}
        >
          <Pressable
            style={[
              styles.attachmentSheet,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.medium,
                borderTopLeftRadius: radius.xl,
                borderTopRightRadius: radius.xl,
                paddingHorizontal: spacing.xl,
                paddingTop: spacing.lg,
                paddingBottom: Math.max(insets.bottom, spacing.xxxl),
              },
            ]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text
              style={[
                typography.h2,
                {
                  color: colors.text.primary,
                  marginBottom: spacing.lg,
                  textAlign: 'center',
                },
              ]}
            >
              Share Media & Files
            </Text>
            <View style={styles.attachmentGrid}>
              <Pressable
                style={({ pressed }) => [
                  styles.attachmentOption,
                  { gap: spacing.sm },
                  pressed && styles.pressed,
                ]}
                onPress={handlePickFromCamera}
              >
                <View
                  style={[
                    styles.attachmentCircle,
                    {
                      borderRadius: radius.full,
                      backgroundColor: '#075E54',
                    },
                  ]}
                >
                  <Camera size={24} color={colors.text.onAccent} />
                </View>
                <Text
                  style={[typography.caption, { color: colors.text.secondary }]}
                >
                  Camera
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.attachmentOption,
                  { gap: spacing.sm },
                  pressed && styles.pressed,
                ]}
                onPress={handlePickFromGallery}
              >
                <View
                  style={[
                    styles.attachmentCircle,
                    {
                      borderRadius: radius.full,
                      backgroundColor: '#128C7E',
                    },
                  ]}
                >
                  <Images size={24} color={colors.text.onAccent} />
                </View>
                <Text
                  style={[typography.caption, { color: colors.text.secondary }]}
                >
                  Photo / Video
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.attachmentOption,
                  { gap: spacing.sm },
                  pressed && styles.pressed,
                ]}
                onPress={handlePickDocument}
              >
                <View
                  style={[
                    styles.attachmentCircle,
                    {
                      borderRadius: radius.full,
                      backgroundColor: '#2E7D32',
                    },
                  ]}
                >
                  <FileText size={24} color={colors.text.onAccent} />
                </View>
                <Text
                  style={[typography.caption, { color: colors.text.secondary }]}
                >
                  Document
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Pre-Send Image/File Preview Modal */}
      <MediaPreviewModal
        attachment={pendingMedia}
        recipientName={contactName}
        onCancel={() => setPendingMedia(null)}
        onSend={handleSendPendingMedia}
      />

      {/* Full-Screen Image Lightbox Viewer */}
      <Modal
        visible={Boolean(viewerImageUrl)}
        transparent
        animationType="fade"
        onRequestClose={() => setViewerImageUrl(null)}
      >
        <SafeAreaView
          style={[styles.viewerContainer, { backgroundColor: colors.bg.primary }]}
        >
          <View
            style={[
              styles.viewerTopBar,
              { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
            ]}
          >
            <IconButton
              icon={<X size={22} color={colors.icon.primary} />}
              onPress={() => setViewerImageUrl(null)}
              accessibilityLabel="Close image viewer"
            />
          </View>
          {viewerImageUrl ? (
            <Image
              source={{ uri: viewerImageUrl }}
              style={styles.viewerImage}
              contentFit="contain"
            />
          ) : null}
        </SafeAreaView>
      </Modal>

      {/* Long-Press Message Action & Quick Emoji Reaction Modal */}
      <MessageActionModal
        visible={Boolean(actionTargetMessage)}
        message={actionTargetMessage}
        currentUserId={currentUserId}
        onClose={() => setActionTargetMessage(null)}
        onReact={(emoji) => {
          if (actionTargetMessage) {
            handleReactMessage(actionTargetMessage, emoji);
          }
        }}
        onReply={() => {
          if (actionTargetMessage) handleStartReply(actionTargetMessage);
        }}
        onCopy={() => {
          if (actionTargetMessage) handleCopyMessage(actionTargetMessage);
        }}
        onForward={() => {
          if (actionTargetMessage) setForwardTargetMessage(actionTargetMessage);
        }}
        onDelete={(deleteType) => {
          if (actionTargetMessage) {
            handleDeleteMessage(actionTargetMessage, deleteType);
          }
        }}
      />

      {/* Forward Message Contact Selector Modal */}
      <ForwardMessageModal
        visible={Boolean(forwardTargetMessage)}
        message={forwardTargetMessage}
        currentUserId={currentUserId}
        token={token}
        onClose={() => setForwardTargetMessage(null)}
        onConfirmForward={handleConfirmForward}
      />

      {/* Contact Info Modal */}
      <ContactInfoModal
        visible={isContactInfoVisible}
        contactName={contactName}
        contactHandle={contactHandle}
        contactEmail={contactEmail}
        contactAvatar={contactAvatar}
        contactAbout={contactAbout}
        statusLabel={
          isContactTyping
            ? 'typing...'
            : isContactOnline
              ? 'online'
              : formatLastSeen(contactLastSeen)
        }
        isOnline={isContactOnline}
        messages={messages}
        isPinned={isPinned}
        isFavorite={isFav}
        onClose={() => setIsContactInfoVisible(false)}
        onTogglePin={() => {
          if (contactId) togglePin(contactId);
        }}
        onToggleFavorite={() => {
          if (contactId) toggleFavorite(contactId);
        }}
        onOpenImage={(url) => {
          setIsContactInfoVisible(false);
          setViewerImageUrl(url);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  dateSeparatorWrap: {
    alignItems: 'center',
    marginVertical: 10,
  },
  dateSeparatorPill: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  headerProfileTrigger: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerInfo: {
    flex: 1,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  chatArea: {
    flex: 1,
  },
  chatContent: {
    flexGrow: 1,
  },
  encryptionCard: {
    maxWidth: '92%',
    alignSelf: 'center',
  },
  errorContainer: {
    borderWidth: 1,
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '90%',
  },
  placeholderCard: {
    borderWidth: 1,
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '90%',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastBanner: {
    position: 'absolute',
    top: 76,
    alignSelf: 'center',
    borderWidth: 1,
    zIndex: 50,
  },
  replyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  replyBannerAccent: {
    width: 3,
    alignSelf: 'stretch',
  },
  replyBannerContent: {
    flex: 1,
  },
  emojiTray: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    borderWidth: 1,
  },
  trayEmojiBtn: {
    padding: 6,
  },
  trayEmojiText: {
    fontSize: 22,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderWidth: 1,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    maxHeight: 112,
  },
  inputIconBtn: {
    paddingHorizontal: 7,
    paddingVertical: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordingBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    height: 48,
  },
  recordingDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  liveWaveformRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 26,
    gap: 2,
    overflow: 'hidden',
  },
  liveWaveBar: {
    width: 2.5,
    borderRadius: 2,
  },
  sendButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 7, 15, 0.65)',
    justifyContent: 'flex-end',
  },
  attachmentSheet: {
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  attachmentGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  attachmentOption: {
    alignItems: 'center',
  },
  attachmentCircle: {
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerContainer: {
    flex: 1,
  },
  viewerTopBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  viewerImage: {
    flex: 1,
    width: '100%',
  },
});
