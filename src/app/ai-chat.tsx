// src/app/ai-chat.tsx
// Dedicated Gemini AI Assistant Chat Screen for TAVRA

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ChevronLeft,
  Copy,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { IconButton } from '@/components/ui/IconButton';
import { SkeletonShimmer } from '@/components/ui/SkeletonShimmer';
import { useAuth } from '@/context/AuthContext';
import {
  AiChatMessage,
  clearAiChatHistory,
  fetchAiChatHistory,
  regenerateLastAiResponse,
  sendAiPrompt,
} from '@/services/aiService';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';
import { logUserActivity } from '@/utils/activityLogger';
import { formatMessageTime } from '@/utils/formatters';

const GEMINI_GRADIENT = ['#00D9C0', '#38BDF8', '#7C3AED'] as const;

const STARTER_PROMPTS = [
  {
    label: 'Write a polite reply',
    prompt: 'Help me write a polite, short reply to reschedule a meeting to tomorrow.',
  },
  {
    label: 'Translate to Gujarati',
    prompt: 'Translate "Good morning! Hope your day goes great." into natural Gujarati.',
  },
  {
    label: 'Summarize text',
    prompt: 'How can you help me summarize long WhatsApp messages or notes?',
  },
  {
    label: 'Weekend ideas',
    prompt: 'Give me 5 fun, budget-friendly weekend plan ideas with friends.',
  },
];

export default function AiChatScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { token } = useAuth();
  const showToast = useToastStore((s) => s.showToast);
  const { colors, isDark, radius, shadows, spacing, typography } = useAuroraTheme();

  const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);

  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [promptText, setPromptText] = useState('');
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isClearing, setIsClearing] = useState(false);
  const [isConfigured, setIsConfigured] = useState(true);
  const [activeModel, setActiveModel] = useState('gemini-3.5-flash-lite');
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);

  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated });
    });
  }, []);

  const applyHistoryResponse = useCallback(
    (res: Awaited<ReturnType<typeof fetchAiChatHistory>>) => {
      if (res.success) {
        setMessages(res.data || []);
        if (typeof res.configured === 'boolean') {
          setIsConfigured(res.configured);
        }
        if (res.model) {
          setActiveModel(res.model);
        }
      } else {
        setHistoryError(res.message || 'Could not load AI chat history.');
      }
      setIsLoadingHistory(false);
      setTimeout(() => scrollToBottom(false), 80);
    },
    [scrollToBottom],
  );

  const handleRetryHistory = useCallback(async () => {
    if (!token) return;
    setIsLoadingHistory(true);
    setHistoryError(null);
    const res = await fetchAiChatHistory(token);
    applyHistoryResponse(res);
  }, [token, applyHistoryResponse]);

  const handleBack = useCallback(() => {
    logUserActivity('INTERACTION', 'User navigated back from TAVRA AI chat');
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/' as any);
    }
  }, [router]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        handleBack();
        return true;
      },
    );
    return () => subscription.remove();
  }, [handleBack]);

  useEffect(() => {
    if (!token) return;
    let isCancelled = false;

    fetchAiChatHistory(token).then((res) => {
      if (!isCancelled) {
        applyHistoryResponse(res);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [token, applyHistoryResponse]);

  useEffect(() => {
    const showEvent =
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent =
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, () => {
      setIsKeyboardVisible(true);
      setTimeout(() => scrollToBottom(true), 80);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setIsKeyboardVisible(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollToBottom]);

  const handleCopyText = useCallback(
    async (text: string) => {
      await Clipboard.setStringAsync(text);
      Haptics.selectionAsync().catch(() => {});
      showToast({
        title: 'Copied to clipboard',
        variant: 'success',
        durationMs: 1800,
      });
    },
    [showToast],
  );

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      const text = (overridePrompt ?? promptText).trim();
      if (!text || isGenerating || !token) return;

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      logUserActivity('INTERACTION', 'Sending prompt to Gemini AI', {
        length: text.length,
      });

      if (!overridePrompt) {
        setPromptText('');
      }
      setLastFailedPrompt(null);

      const tempUserMsg: AiChatMessage = {
        _id: `temp-user-${Date.now()}`,
        role: 'user',
        text,
        createdAt: new Date().toISOString(),
        isPending: true,
      };

      setMessages((prev) => [...prev, tempUserMsg]);
      setIsGenerating(true);
      setTimeout(() => scrollToBottom(true), 50);

      const res = await sendAiPrompt(text, token);

      setIsGenerating(false);

      if (res.success && res.data) {
        setIsConfigured(true);
        setMessages((prev) => [
          ...prev.filter((m) => m._id !== tempUserMsg._id),
          res.data!.userMessage,
          res.data!.assistantMessage,
        ]);
        setTimeout(() => scrollToBottom(true), 60);
      } else {
        setMessages((prev) => prev.filter((m) => m._id !== tempUserMsg._id));
        setLastFailedPrompt(text);
        if (!overridePrompt) {
          setPromptText(text);
        }
        const errMsg = res.message || 'Gemini could not reply right now.';
        if (errMsg.toLowerCase().includes('gemini_api_key')) {
          setIsConfigured(false);
        }
        showToast({
          title: 'Gemini AI Error',
          subtitle: errMsg,
          variant: 'error',
          durationMs: 3600,
        });
      }
    },
    [promptText, isGenerating, token, scrollToBottom, showToast],
  );

  const handleRegenerate = useCallback(async () => {
    if (isGenerating || !token || messages.length === 0) return;

    Haptics.selectionAsync().catch(() => {});
    setIsGenerating(true);
    setLastFailedPrompt(null);

    const res = await regenerateLastAiResponse(token);
    setIsGenerating(false);

    if (res.success && res.data) {
      setMessages((prev) => {
        const lastUserIndex = [...prev]
          .reverse()
          .findIndex((m) => m.role === 'user');
        if (lastUserIndex === -1) {
          return [...prev, res.data!.assistantMessage];
        }
        const actualIdx = prev.length - 1 - lastUserIndex;
        return [...prev.slice(0, actualIdx + 1), res.data!.assistantMessage];
      });
      setTimeout(() => scrollToBottom(true), 60);
    } else {
      showToast({
        title: 'Regenerate failed',
        subtitle: res.message || 'Please try again.',
        variant: 'error',
      });
    }
  }, [isGenerating, token, messages.length, scrollToBottom, showToast]);

  const handleClearChat = useCallback(() => {
    if (messages.length === 0 || isClearing || isGenerating) return;

    Alert.alert(
      'Clear Gemini AI Chat?',
      'This will remove all messages in your TAVRA AI conversation.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            setIsClearing(true);
            const res = await clearAiChatHistory(token);
            setIsClearing(false);
            if (res.success) {
              setMessages([]);
              setLastFailedPrompt(null);
              showToast({
                title: 'AI chat cleared',
                variant: 'info',
              });
            } else {
              showToast({
                title: 'Could not clear chat',
                subtitle: res.message,
                variant: 'error',
              });
            }
          },
        },
      ],
    );
  }, [messages.length, isClearing, isGenerating, token, showToast]);

  const lastModelMsgId = [...messages]
    .reverse()
    .find((m) => m.role === 'model' && !m.isError)?._id;

  const canSend = promptText.trim().length > 0 && !isGenerating;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.secondary }]}
      edges={['top', 'left', 'right']}
    >
      <AuroraBackground variant="chat" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.bg.secondary,
              borderBottomColor: colors.border.subtle,
              paddingHorizontal: spacing.md,
              paddingVertical: spacing.sm + 2,
              gap: spacing.sm,
            },
          ]}
        >
          <IconButton
            icon={<ChevronLeft size={24} color={colors.icon.primary} />}
            onPress={handleBack}
            accessibilityLabel="Go back"
            size={38}
          />

          <LinearGradient
            colors={GEMINI_GRADIENT}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.aiAvatarRing, { borderRadius: radius.full }]}
          >
            <View
              style={[
                styles.aiAvatarInner,
                {
                  backgroundColor: isDark ? '#121B2E' : '#FFFFFF',
                  borderRadius: radius.full,
                },
              ]}
            >
              <Sparkles
                size={19}
                color={isDark ? colors.icon.primary : '#6366F1'}
                strokeWidth={2.2}
              />
            </View>
          </LinearGradient>

          <View style={styles.headerMeta}>
            <View style={[styles.titleRow, { gap: spacing.xs }]}>
              <Text
                style={[typography.h2, { color: colors.text.primary }]}
                numberOfLines={1}
              >
                TAVRA AI
              </Text>
              <View
                style={[
                  styles.geminiBadge,
                  {
                    backgroundColor: isDark
                      ? 'rgba(56, 189, 248, 0.16)'
                      : 'rgba(99, 102, 241, 0.12)',
                    borderRadius: radius.full,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.micro,
                    {
                      color: isDark ? '#38BDF8' : '#6366F1',
                      fontWeight: '700',
                    },
                  ]}
                >
                  Gemini
                </Text>
              </View>
            </View>
            <Text
              style={[
                typography.micro,
                {
                  color: isGenerating
                    ? isDark
                      ? '#38BDF8'
                      : '#6366F1'
                    : colors.text.secondary,
                },
              ]}
              numberOfLines={1}
            >
              {isGenerating
                ? 'Thinking...'
                : isConfigured
                  ? `Powered by ${activeModel}`
                  : 'GEMINI_API_KEY not set in backend/.env'}
            </Text>
          </View>

          <IconButton
            icon={
              isClearing ? (
                <ActivityIndicator size="small" color={colors.text.secondary} />
              ) : (
                <Trash2
                  size={20}
                  color={
                    messages.length > 0
                      ? colors.icon.secondary
                      : colors.icon.muted
                  }
                />
              )
            }
            onPress={handleClearChat}
            disabled={messages.length === 0 || isClearing || isGenerating}
            accessibilityLabel="Clear AI chat"
            size={38}
          />
        </View>

        {/* Body + Composer */}
          {/* Optional API Key Warning Banner */}
          {!isConfigured && (
            <View
              style={[
                styles.warningBanner,
                {
                  backgroundColor: colors.status.warningSoft,
                  borderColor: colors.status.warning,
                  marginHorizontal: spacing.md,
                  marginTop: spacing.sm,
                  borderRadius: radius.md,
                  padding: spacing.md,
                  gap: spacing.sm,
                },
              ]}
            >
              <AlertCircle size={18} color={colors.status.warning} />
              <Text
                style={[
                  typography.caption,
                  { color: colors.text.primary, flex: 1 },
                ]}
              >
                Add <Text style={{ fontWeight: '700' }}>GEMINI_API_KEY</Text> in{' '}
                <Text style={{ fontWeight: '700' }}>backend/.env</Text> and restart
                your backend server to chat with Gemini.
              </Text>
            </View>
          )}

          <ScrollView
            ref={scrollViewRef}
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              {
                paddingHorizontal: spacing.md,
                paddingTop: spacing.md,
                paddingBottom: spacing.md,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            onContentSizeChange={() => {
              if (messages.length > 0) {
                scrollToBottom(false);
              }
            }}
          >
            {isLoadingHistory ? (
              <View style={{ paddingTop: spacing.sm }}>
                <SkeletonShimmer rows={5} />
              </View>
            ) : historyError ? (
              <View
                style={[
                  styles.centerCard,
                  {
                    backgroundColor: colors.bg.secondary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.xl,
                    padding: spacing.xl,
                    gap: spacing.md,
                  },
                ]}
              >
                <AlertCircle size={28} color={colors.status.error} />
                <Text
                  style={[
                    typography.body,
                    { color: colors.text.primary, textAlign: 'center' },
                  ]}
                >
                  {historyError}
                </Text>
                <Pressable
                  onPress={handleRetryHistory}
                  style={[
                    styles.retryBtn,
                    {
                      backgroundColor: colors.accent.primary,
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.sm,
                    },
                  ]}
                >
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: colors.text.onAccent },
                    ]}
                  >
                    Retry
                  </Text>
                </Pressable>
              </View>
            ) : messages.length === 0 ? (
              <Animated.View
                entering={FadeInDown.duration(320)}
                style={[
                  styles.emptyWrap,
                  { paddingTop: spacing.xl, gap: spacing.lg },
                ]}
              >
                <View
                  style={[
                    styles.centerCard,
                    {
                      backgroundColor: colors.bg.secondary,
                      borderColor: colors.border.subtle,
                      borderRadius: radius.xl,
                      padding: spacing.xl,
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <LinearGradient
                    colors={GEMINI_GRADIENT}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.heroBadge, { borderRadius: radius.full }]}
                  >
                    <Sparkles size={26} color="#FFFFFF" strokeWidth={2.2} />
                  </LinearGradient>
                  <Text
                    style={[
                      typography.h2,
                      {
                        color: colors.text.primary,
                        textAlign: 'center',
                        marginTop: spacing.xs,
                      },
                    ]}
                  >
                    Ask TAVRA AI anything
                  </Text>
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.text.secondary, textAlign: 'center' },
                    ]}
                  >
                    Powered by Google Gemini. Ask questions, draft messages,
                    translate languages, or brainstorm ideas.
                  </Text>
                </View>

                <View style={{ gap: spacing.sm }}>
                  <Text
                    style={[
                      typography.micro,
                      {
                        color: colors.text.muted,
                        textTransform: 'uppercase',
                        letterSpacing: 0.6,
                        paddingHorizontal: spacing.xs,
                      },
                    ]}
                  >
                    Try asking
                  </Text>
                  <View style={[styles.chipsGrid, { gap: spacing.sm }]}>
                    {STARTER_PROMPTS.map((item) => (
                      <Pressable
                        key={item.label}
                        onPress={() => handleSend(item.prompt)}
                        style={({ pressed }) => [
                          styles.starterChip,
                          {
                            backgroundColor: colors.bg.secondary,
                            borderColor: colors.border.medium,
                            borderRadius: radius.lg,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm + 2,
                            opacity: pressed ? 0.78 : 1,
                          },
                        ]}
                      >
                        <Sparkles
                          size={14}
                          color={isDark ? colors.icon.primary : '#6366F1'}
                        />
                        <Text
                          style={[
                            typography.caption,
                            { color: colors.text.primary, fontWeight: '600' },
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </Animated.View>
            ) : (
              <View style={{ gap: spacing.sm + 2 }}>
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isLatestModel = msg._id === lastModelMsgId;

                  return (
                    <View
                      key={msg._id}
                      style={[
                        styles.bubbleRow,
                        isUser ? styles.bubbleRowRight : styles.bubbleRowLeft,
                      ]}
                    >
                      <Pressable
                        onLongPress={() => handleCopyText(msg.text)}
                        style={[
                          styles.bubble,
                          {
                            backgroundColor: isUser
                              ? colors.bubble.sent
                              : colors.bubble.received,
                            borderColor: isUser
                              ? colors.bubble.sentBorder
                              : colors.bubble.receivedBorder,
                            borderRadius: radius.lg,
                            borderBottomRightRadius: isUser ? 4 : radius.lg,
                            borderBottomLeftRadius: isUser ? radius.lg : 4,
                            paddingHorizontal: spacing.md,
                            paddingVertical: spacing.sm + 2,
                            opacity: msg.isPending ? 0.72 : 1,
                          },
                        ]}
                      >
                        {!isUser && (
                          <View style={[styles.aiLabelRow, { gap: 4, marginBottom: 4 }]}>
                            <Sparkles
                              size={12}
                              color={isDark ? colors.icon.primary : '#6366F1'}
                            />
                            <Text
                              style={[
                                typography.micro,
                                {
                                  color: isDark ? '#38BDF8' : '#6366F1',
                                  fontWeight: '700',
                                },
                              ]}
                            >
                              Gemini
                            </Text>
                          </View>
                        )}

                        <Text
                          selectable
                          style={[
                            typography.body,
                            {
                              color: isUser
                                ? colors.bubble.sentText
                                : colors.bubble.receivedText,
                              lineHeight: 21,
                            },
                          ]}
                        >
                          {msg.text}
                        </Text>

                        <View style={[styles.bubbleFooter, { gap: spacing.sm }]}>
                          <Text
                            style={[
                              typography.micro,
                              {
                                color: isUser
                                  ? colors.bubble.sentMeta
                                  : colors.bubble.receivedMeta,
                              },
                            ]}
                          >
                            {msg.isPending
                              ? 'Sending...'
                              : formatMessageTime(msg.createdAt)}
                          </Text>

                          {!isUser && (
                            <View style={[styles.bubbleActions, { gap: spacing.sm }]}>
                              <Pressable
                                onPress={() => handleCopyText(msg.text)}
                                hitSlop={8}
                                accessibilityLabel="Copy response"
                                style={({ pressed }) => [
                                  styles.inlineActionBtn,
                                  { opacity: pressed ? 0.6 : 1 },
                                ]}
                              >
                                <Copy size={13} color={colors.icon.muted} />
                              </Pressable>

                              {isLatestModel && !isGenerating && (
                                <Pressable
                                  onPress={handleRegenerate}
                                  hitSlop={8}
                                  accessibilityLabel="Regenerate response"
                                  style={({ pressed }) => [
                                    styles.inlineActionBtn,
                                    { opacity: pressed ? 0.6 : 1 },
                                  ]}
                                >
                                  <RotateCcw size={13} color={colors.icon.muted} />
                                </Pressable>
                              )}
                            </View>
                          )}
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
          </ScrollView>

          {/* Typing / Thinking Indicator */}
          {isGenerating && (
            <View style={{ paddingTop: spacing.xs }}>
              <TypingIndicator contactName="Gemini AI" />
            </View>
          )}

          {/* Quick Retry Pill if last request failed */}
          {lastFailedPrompt && !isGenerating && (
            <View
              style={[
                styles.retryStrip,
                {
                  paddingHorizontal: spacing.md,
                  paddingBottom: spacing.xs,
                },
              ]}
            >
              <Pressable
                onPress={() => handleSend(lastFailedPrompt)}
                style={[
                  styles.retryChip,
                  {
                    backgroundColor: colors.status.errorSoft,
                    borderColor: colors.status.error,
                    borderRadius: radius.full,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    gap: spacing.xs,
                  },
                ]}
              >
                <RotateCcw size={13} color={colors.status.error} />
                <Text
                  style={[
                    typography.micro,
                    { color: colors.status.error, fontWeight: '700' },
                  ]}
                >
                  Tap to retry last prompt
                </Text>
              </Pressable>
            </View>
          )}

          {/* Composer Bar */}
          <View
            style={[
              styles.composerBar,
              {
                paddingHorizontal: spacing.md,
                paddingTop: spacing.xs,
                paddingBottom: isKeyboardVisible
                  ? spacing.sm
                  : Math.max(insets.bottom, spacing.md),
                gap: spacing.sm,
              },
            ]}
          >
            <View
              style={[
                styles.inputPill,
                shadows.soft,
                {
                  backgroundColor: colors.bg.glassStrong,
                  borderColor: colors.border.medium,
                  borderRadius: radius.xl,
                  paddingHorizontal: spacing.md,
                  paddingVertical: Platform.OS === 'ios' ? spacing.sm : spacing.xs,
                },
              ]}
            >
              <Sparkles
                size={18}
                color={isDark ? colors.icon.primary : '#6366F1'}
                style={{ marginRight: spacing.xs }}
              />
              <TextInput
                value={promptText}
                onChangeText={setPromptText}
                placeholder="Ask Gemini anything..."
                placeholderTextColor={colors.text.muted}
                multiline
                maxLength={4000}
                editable={!isGenerating}
                onFocus={() => setTimeout(() => scrollToBottom(true), 120)}
                style={[
                  typography.body,
                  styles.textInput,
                  { color: colors.text.primary },
                ]}
                onSubmitEditing={() => {
                  if (Platform.OS === 'web') {
                    handleSend();
                  }
                }}
              />
            </View>

            <Pressable
              onPress={() => handleSend()}
              disabled={!canSend}
              accessibilityLabel="Send prompt to Gemini"
              style={({ pressed }) => [
                styles.sendBtnWrap,
                {
                  opacity: !canSend ? 0.45 : pressed ? 0.85 : 1,
                },
              ]}
            >
              <LinearGradient
                colors={GEMINI_GRADIENT}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.sendBtn, shadows.glow, { borderRadius: radius.full }]}
              >
                {isGenerating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={19} color="#FFFFFF" />
                )}
              </LinearGradient>
            </Pressable>
          </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  aiAvatarRing: {
    width: 40,
    height: 40,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiAvatarInner: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerMeta: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  geminiBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  warningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  centerCard: {
    alignItems: 'center',
    borderWidth: 1,
  },
  heroBadge: {
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  starterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    gap: 6,
  },
  retryBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleRow: {
    flexDirection: 'row',
    width: '100%',
  },
  bubbleRowRight: {
    justifyContent: 'flex-end',
  },
  bubbleRowLeft: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '84%',
    borderWidth: 1,
  },
  aiLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bubbleFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  bubbleActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineActionBtn: {
    padding: 2,
  },
  retryStrip: {
    alignItems: 'center',
  },
  retryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  composerBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  inputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    minHeight: 46,
    maxHeight: 130,
  },
  textInput: {
    flex: 1,
    paddingVertical: Platform.OS === 'ios' ? 4 : 6,
    maxHeight: 112,
  },
  sendBtnWrap: {
    marginBottom: 1,
  },
  sendBtn: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
