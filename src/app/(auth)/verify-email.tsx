// src/app/(auth)/verify-email.tsx
// Email Input & 6-Digit OTP Verification Screen with Keyboard-Aware Dynamic Layout

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  Clock,
  Mail,
  Send,
  UserCircle2,
} from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { useAuth } from '@/context/AuthContext';
import {
  registerUser,
  resendVerificationOtp,
  verifyEmailOtp,
} from '@/services/authService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { IconButton } from '@/components/ui/IconButton';
import {
  logAuthError,
  logAuthSuccess,
  logUserActivity,
} from '@/utils/activityLogger';
import {
  extractOtpFromText,
  useEmailOtpAutofill,
} from '@/hooks/useEmailOtpAutofill';

const OTP_EXPIRY_SECONDS = 300;
const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();

  const params = useLocalSearchParams<{
    fullName?: string;
    userId?: string;
    mobileNumber?: string;
    password?: string;
    email?: string;
  }>();

  const fullName = params.fullName || 'User';
  const userId = params.userId || '';
  const mobileNumber = params.mobileNumber || '';
  const initialPassword = params.password || '';

  const [email, setEmail] = useState(params.email || '');
  const [isOtpSent, setIsOtpSent] = useState(Boolean(params.email));
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const [expirySeconds, setExpirySeconds] = useState(OTP_EXPIRY_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState(
    params.email
      ? 'A 6-digit verification code has been sent to your email.'
      : '',
  );

  const otpInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scrollViewRef = useRef<KeyboardAwareScrollView>(null);
  const handleVerifyRef = useRef<(codeToVerify?: string) => Promise<void>>(
    async () => {},
  );

  const scrollToTop = () => {
    if (scrollViewRef.current?.scrollToPosition) {
      scrollViewRef.current.scrollToPosition(0, 0, true);
    }
  };

  useEffect(() => {
    if (!isOtpSent) return;

    const timer = setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [isOtpSent]);

  const handleOtpAutofill = useCallback(
    (code: string) => {
      setOtp(code);
      setErrorMessage('');
      setSuccessMessage('6-digit OTP auto-filled.');
      if (!isVerifying) {
        handleVerifyRef.current(code);
      }
    },
    [isVerifying],
  );

  const { pasteOtpFromClipboard } = useEmailOtpAutofill({
    enabled: isOtpSent && !isVerifying,
    currentOtp: otp,
    onOtpDetected: handleOtpAutofill,
  });

  const formatTime = (totalSeconds: number): string => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds
      .toString()
      .padStart(2, '0')}`;
  };

  const handleSendOtp = async () => {
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setErrorMessage(
        'Email not found. Please enter your original email address.',
      );
      logAuthError(
        'SIGNUP',
        'Email not found: User clicked OTP without entering an email address',
      );
      return;
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage(
        'Email not found. Please enter a valid, original email address.',
      );
      logAuthError(
        'SIGNUP',
        `Email not found: Invalid pattern "${trimmedEmail}"`,
      );
      return;
    }

    if (!mobileNumber.trim()) {
      setErrorMessage('Mobile number is required. Please go back and enter your mobile number.');
      logAuthError('SIGNUP', 'Missing mobile number in verify-email step');
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsSendingOtp(true);

    try {
      logUserActivity(
        'AUTH',
        `Requesting OTP dispatch for email: ${trimmedEmail} (@${userId})`,
      );

      const result = await registerUser(
        fullName,
        userId,
        trimmedEmail,
        mobileNumber,
        initialPassword,
      );

      if (result.success) {
        logAuthSuccess('SIGNUP', `OTP sent successfully to ${trimmedEmail}`);
        setIsOtpSent(true);
        setSuccessMessage(`Verification code sent to ${trimmedEmail}`);
        setExpirySeconds(OTP_EXPIRY_SECONDS);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);

        setTimeout(() => {
          scrollToTop();
          otpInputRef.current?.focus();
        }, 300);
      } else {
        const failureReason =
          result.message ||
          'Failed to send verification code. Please try again.';
        logAuthError('SIGNUP', failureReason);
        setErrorMessage(failureReason);
      }
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred while sending OTP.';
      logAuthError('SIGNUP', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerify = async (codeToVerify?: string) => {
    Keyboard.dismiss();

    const code = (codeToVerify ?? otp).trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setErrorMessage(
        'Email not found. Please enter your original email address.',
      );
      return;
    }

    if (code.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    if (expirySeconds === 0) {
      setErrorMessage(
        'Verification code has expired. Please tap Resend Code.',
      );
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsVerifying(true);

    try {
      logUserActivity('AUTH', `Verifying OTP for ${trimmedEmail}`);
      const result = await verifyEmailOtp(trimmedEmail, code, userId);

      if (result.success && result.token && result.user) {
        logAuthSuccess('VERIFY_EMAIL', `Account activated for ${trimmedEmail}`, {
          user: result.user,
        });

        setSuccessMessage('Email verified successfully! Welcome to TAVRA.');

        await login(result.token, {
          ...result.user,
          id: result.user.id || result.user._id,
          fullName: result.user.fullName || result.user.name || fullName,
          name: result.user.fullName || result.user.name || fullName,
          userId: result.user.userId || userId,
          email: result.user.email || trimmedEmail,
          isEmailVerified: true,
        });

        setTimeout(() => {
          router.replace('/' as any);
        }, 800);
      } else {
        const failureReason =
          result.message || 'Incorrect verification code. Please try again.';
        logAuthError('VERIFY_EMAIL', failureReason);
        setErrorMessage(failureReason);
      }
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'An error occurred during verification.';
      logAuthError('VERIFY_EMAIL', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    handleVerifyRef.current = handleVerify;
  });

  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage(
        'Email not found. Please enter your original email address first.',
      );
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsResending(true);

    try {
      logUserActivity('AUTH', `Requesting OTP resend for ${trimmedEmail}`);
      const result = await resendVerificationOtp(trimmedEmail, userId);

      if (result.success) {
        setSuccessMessage('A new 6-digit code has been sent to your email.');
        setOtp('');
        setExpirySeconds(OTP_EXPIRY_SECONDS);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        otpInputRef.current?.focus();
      } else {
        const failureReason =
          result.message || 'Failed to resend code. Please try again.';
        setErrorMessage(failureReason);
        if (result.retryAfter) {
          setResendCooldown(result.retryAfter);
        }
      }
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Failed to resend verification code.',
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleEditEmail = () => {
    Keyboard.dismiss();
    setIsOtpSent(false);
    setOtp('');
    setSuccessMessage('');
    setErrorMessage('');
    setTimeout(() => {
      scrollToTop();
    }, 100);
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
    >
      <AuroraBackground />
      <KeyboardAwareScrollView
        ref={scrollViewRef}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: spacing.xl,
            paddingTop: spacing.sm,
            paddingBottom: spacing.huge,
          },
        ]}
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 120}
        extraHeight={130}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.topBar, { paddingVertical: spacing.md }]}>
          <IconButton
            icon={<ArrowLeft size={20} color={colors.text.primary} />}
            onPress={() => router.back()}
          />
          <Text style={[typography.h2, { color: colors.text.primary }]}>
            {isOtpSent ? 'Verify Code' : 'Email Verification'}
          </Text>
          <View style={{ width: 40 }} />
        </View>

        {!isOtpSent ? (
          <View style={styles.contentWrapper}>
            <View style={[styles.header, { marginBottom: spacing.lg }]}>
              <Text
                style={[
                  typography.h1,
                  { color: colors.text.primary, marginBottom: spacing.xs },
                ]}
              >
                Verify Your Email
              </Text>
              <Text
                style={[
                  typography.body,
                  {
                    color: colors.text.secondary,
                    textAlign: 'center',
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                Enter your original email address to receive your 6-digit OTP code
              </Text>
              {userId ? (
                <View
                  style={[
                    styles.userBadge,
                    {
                      backgroundColor: colors.accent.primarySoft,
                      borderColor: colors.border.glow,
                      borderRadius: radius.full,
                      paddingVertical: spacing.xs,
                      paddingHorizontal: spacing.md,
                      marginTop: spacing.md,
                      gap: spacing.xs,
                    },
                  ]}
                >
                  <UserCircle2 size={15} color={colors.accent.secondary} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.accent.secondary, fontWeight: '600' },
                    ]}
                  >
                    Registering as @{userId}
                  </Text>
                </View>
              ) : null}
            </View>

            <GlassCard elevated padding={spacing.xl}>
              {errorMessage ? (
                <View
                  style={[
                    styles.feedbackBox,
                    {
                      backgroundColor: colors.status.errorSoft,
                      borderLeftColor: colors.status.error,
                      borderRadius: radius.md,
                      padding: spacing.md,
                      marginBottom: spacing.md,
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <AlertCircle size={19} color={colors.status.error} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.status.error, flex: 1 },
                    ]}
                  >
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.text.primary,
                    fontWeight: '600',
                    marginBottom: spacing.xs + 2,
                  },
                ]}
              >
                Email Address
              </Text>
              <View
                style={[
                  styles.inputContainer,
                  {
                    backgroundColor: colors.bg.secondary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Mail size={18} color={colors.text.muted} />
                <TextInput
                  style={[
                    typography.body,
                    styles.input,
                    { color: colors.text.primary },
                  ]}
                  placeholder="example@mail.com"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (errorMessage) setErrorMessage('');
                  }}
                  onSubmitEditing={handleSendOtp}
                  returnKeyType="done"
                />
              </View>

              <GradientButton
                label="Send OTP Code"
                loading={isSendingOtp}
                loadingLabel="Sending OTP..."
                icon={<Send size={17} color={colors.text.onAccent} />}
                onPress={handleSendOtp}
                style={{ marginTop: spacing.xl }}
              />
            </GlassCard>
          </View>
        ) : (
          <View style={styles.contentWrapper}>
            <View style={[styles.compactHeader, { marginBottom: spacing.md }]}>
              <Text
                style={[
                  typography.h2,
                  { color: colors.text.primary, marginBottom: spacing.sm },
                ]}
              >
                Enter 6-Digit Code
              </Text>

              <View
                style={[
                  styles.emailPillContainer,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.full,
                    paddingVertical: spacing.xs + 2,
                    paddingHorizontal: spacing.md,
                    gap: spacing.sm,
                  },
                ]}
              >
                <Mail size={14} color={colors.accent.secondary} />
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.primary, flexShrink: 1 },
                  ]}
                  numberOfLines={1}
                >
                  {email}
                </Text>
                <Pressable
                  onPress={handleEditEmail}
                  style={[
                    styles.editBtn,
                    {
                      backgroundColor: colors.accent.primary,
                      borderRadius: radius.full,
                      paddingVertical: 2,
                      paddingHorizontal: spacing.sm,
                    },
                  ]}
                  hitSlop={8}
                >
                  <Text
                    style={[
                      typography.micro,
                      { color: colors.text.onAccent, fontWeight: '700' },
                    ]}
                  >
                    Edit
                  </Text>
                </Pressable>
              </View>
            </View>

            <GlassCard elevated padding={spacing.xl}>
              {errorMessage ? (
                <View
                  style={[
                    styles.feedbackBox,
                    {
                      backgroundColor: colors.status.errorSoft,
                      borderLeftColor: colors.status.error,
                      borderRadius: radius.md,
                      padding: spacing.md,
                      marginBottom: spacing.md,
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <AlertCircle size={19} color={colors.status.error} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.status.error, flex: 1 },
                    ]}
                  >
                    {errorMessage}
                  </Text>
                </View>
              ) : null}

              {successMessage ? (
                <View
                  style={[
                    styles.feedbackBox,
                    {
                      backgroundColor: colors.status.successSoft,
                      borderLeftColor: colors.status.success,
                      borderRadius: radius.md,
                      padding: spacing.md,
                      marginBottom: spacing.md,
                      gap: spacing.sm,
                    },
                  ]}
                >
                  <CheckCircle2 size={19} color={colors.status.success} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.status.success, flex: 1 },
                    ]}
                  >
                    {successMessage}
                  </Text>
                </View>
              ) : null}

              <View
                style={[styles.otpBoxesWrapper, { marginVertical: spacing.md }]}
              >
                <View style={styles.otpBoxesContainer} pointerEvents="none">
                  {[0, 1, 2, 3, 4, 5].map((index) => {
                    const char = otp[index] || '';
                    const isFocused = otp.length === index;
                    return (
                      <View
                        key={index}
                        style={[
                          styles.otpBox,
                          {
                            borderRadius: radius.md,
                            backgroundColor: colors.bg.secondary,
                            borderColor:
                              isFocused || char
                                ? colors.accent.primary
                                : colors.border.subtle,
                          },
                          isFocused && shadows.glow,
                        ]}
                      >
                        <Text
                          style={[
                            typography.h1,
                            { color: colors.text.primary },
                          ]}
                        >
                          {char}
                        </Text>
                      </View>
                    );
                  })}
                </View>

                <TextInput
                  ref={otpInputRef}
                  style={styles.realOtpInputOverlay}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                  importantForAutofill="yes"
                  value={otp}
                  onChangeText={(text) => {
                    const numeric = extractOtpFromText(text);
                    setOtp(numeric);
                    if (errorMessage) setErrorMessage('');
                    if (numeric.length === 6 && !isVerifying) {
                      handleVerify(numeric);
                    }
                  }}
                  caretHidden={true}
                  autoFocus
                />
              </View>

              <View
                style={{
                  alignItems: 'center',
                  marginBottom: spacing.xs,
                }}
              >
                <Pressable
                  onPress={async () => {
                    const pasted = await pasteOtpFromClipboard();
                    if (!pasted) {
                      setErrorMessage(
                        'No 6-digit OTP found in clipboard. Copy the code from your email first.',
                      );
                    }
                  }}
                  hitSlop={8}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <ClipboardPaste size={14} color={colors.accent.secondary} />
                  <Text
                    style={[
                      typography.caption,
                      { color: colors.accent.secondary, fontWeight: '600' },
                    ]}
                  >
                    Paste OTP from Email
                  </Text>
                </Pressable>
              </View>

              <View style={[styles.timerRow, { gap: spacing.xs + 2 }]}>
                <Clock
                  size={15}
                  color={
                    expirySeconds > 30
                      ? colors.text.secondary
                      : colors.status.error
                  }
                />
                <Text
                  style={[
                    typography.caption,
                    {
                      color:
                        expirySeconds <= 30
                          ? colors.status.error
                          : colors.text.secondary,
                    },
                  ]}
                >
                  Code expires in: {formatTime(expirySeconds)}
                </Text>
              </View>

              <GradientButton
                label="Verify & Complete Registration"
                loading={isVerifying}
                loadingLabel="Verifying Code..."
                disabled={isVerifying || otp.length !== 6}
                onPress={() => handleVerify()}
                style={{ marginTop: spacing.lg }}
              />

              <View style={[styles.resendSection, { marginTop: spacing.xl }]}>
                <Text
                  style={[typography.body, { color: colors.text.secondary }]}
                >
                  {"Didn't receive the email? "}
                </Text>
                {resendCooldown > 0 ? (
                  <Text
                    style={[
                      typography.bodySemiBold,
                      { color: colors.text.muted },
                    ]}
                  >
                    Resend in {resendCooldown}s
                  </Text>
                ) : (
                  <Pressable
                    onPress={handleResend}
                    disabled={isResending}
                    hitSlop={8}
                  >
                    {isResending ? (
                      <ActivityIndicator
                        size="small"
                        color={colors.accent.secondary}
                      />
                    ) : (
                      <Text
                        style={[
                          typography.bodySemiBold,
                          { color: colors.accent.secondary },
                        ]}
                      >
                        Resend Code
                      </Text>
                    )}
                  </Pressable>
                )}
              </View>
            </GlassCard>
          </View>
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    marginTop: 8,
  },
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  compactHeader: {
    alignItems: 'center',
    marginTop: 4,
  },
  emailPillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    maxWidth: '92%',
  },
  editBtn: {},
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
  },
  otpBoxesWrapper: {
    position: 'relative',
    alignSelf: 'center',
    width: '100%',
  },
  otpBoxesContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  realOtpInputOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 56,
    opacity: 0.01,
    color: 'transparent',
  },
  otpBox: {
    width: 46,
    height: 56,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  resendSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
