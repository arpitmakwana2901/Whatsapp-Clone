// src/app/(auth)/verify-otp.tsx
// Step 2: Email ID Entry + Inline "Send OTP" Box + 6-Digit Email OTP Verification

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
} from 'lucide-react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { useAuth } from '@/context/AuthContext';
import {
  resendMobileOtp,
  sendMobileOtp,
  verifyMobileOtp,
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
import { validateSimMobileNumber } from '@/utils/phoneValidation';
import {
  extractOtpFromText,
  useEmailOtpAutofill,
} from '@/hooks/useEmailOtpAutofill';

const OTP_EXPIRY_SECONDS = 300;
const RESEND_COOLDOWN_SECONDS = 60;
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

export default function VerifyEmailOtpScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();

  const params = useLocalSearchParams<{
    fullName?: string;
    mobileNumber?: string;
  }>();

  const fullName =
    (Array.isArray(params.fullName) ? params.fullName[0] : params.fullName) ||
    'User';
  const mobileNumber =
    (Array.isArray(params.mobileNumber)
      ? params.mobileNumber[0]
      : params.mobileNumber) || '';

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  const [expirySeconds, setExpirySeconds] = useState(OTP_EXPIRY_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const otpInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const handleVerifyRef = useRef<(codeToVerify?: string) => Promise<void>>(
    async () => {},
  );

  useEffect(() => {
    logUserActivity('NAV', 'User opened Email OTP Verification screen', {
      mobileNumber,
    });
  }, [mobileNumber]);

  useEffect(() => {
    if (!otpSent) return;
    const timer = setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [otpSent]);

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
    enabled: otpSent && !isVerifying,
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

  const validateMobileForOtp = (): boolean => {
    if (!mobileNumber.trim()) {
      setErrorMessage('Mobile number is missing. Please go back and enter it.');
      return false;
    }

    const phoneCheck = validateSimMobileNumber(mobileNumber);
    if (!phoneCheck.valid) {
      setErrorMessage(
        phoneCheck.message || 'Please go back and enter an original, valid SIM mobile number.',
      );
      return false;
    }

    return true;
  };

  const handleSendOtp = async () => {
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();

    if (!validateMobileForOtp()) {
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (isSendingOtp || (otpSent && resendCooldown > 0)) {
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsSendingOtp(true);

    try {
      logUserActivity(
        'AUTH',
        `Requesting email OTP for ${trimmedEmail} (${mobileNumber})`,
      );
      const result = await sendMobileOtp(fullName, mobileNumber, trimmedEmail);

      if (result.success) {
        setOtp('');
        setOtpSent(true);
        setExpirySeconds(OTP_EXPIRY_SECONDS);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setSuccessMessage(`6-digit OTP sent to ${trimmedEmail}.`);
        setTimeout(() => otpInputRef.current?.focus(), 150);
      } else {
        const failureReason =
          result.message || 'Failed to send OTP email. Please try again.';
        logAuthError('MOBILE_OTP_SEND', failureReason);
        setErrorMessage(failureReason);
        if (result.retryAfter) {
          setOtpSent(true);
          setResendCooldown(result.retryAfter);
        }
      }
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'Failed to send OTP email. Please check your connection.';
      logAuthError('MOBILE_OTP_SEND', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerify = async (codeToVerify?: string) => {
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();
    const code = (codeToVerify ?? otp).trim();

    if (!validateMobileForOtp()) {
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address first.');
      return;
    }

    if (!otpSent) {
      setErrorMessage('Please tap Send OTP to receive your 6-digit email code.');
      return;
    }

    if (code.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit OTP code.');
      return;
    }

    if (expirySeconds === 0) {
      setErrorMessage(
        'OTP has expired. Please tap Resend OTP to get a new code.',
      );
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsVerifying(true);

    try {
      logUserActivity(
        'AUTH',
        `Verifying email OTP for ${trimmedEmail} (${mobileNumber})`,
      );
      const result = await verifyMobileOtp(
        mobileNumber,
        trimmedEmail,
        code,
        fullName,
      );

      if (result.success && result.token && result.user) {
        logAuthSuccess(
          'MOBILE_OTP_VERIFY',
          `Verified ${mobileNumber} / ${trimmedEmail}`,
          { user: result.user },
        );

        setSuccessMessage('Verified! Opening TAVRA...');

        await login(result.token, {
          ...result.user,
          id: result.user.id || result.user._id,
          fullName: result.user.fullName || result.user.name || fullName,
          name: result.user.fullName || result.user.name || fullName,
          email: result.user.email || trimmedEmail,
          mobileNumber: result.user.mobileNumber || mobileNumber,
          isEmailVerified: true,
          isMobileVerified: true,
        });

        router.replace('/' as any);
      } else {
        const failureReason =
          result.message || 'Incorrect OTP code. Please try again.';
        logAuthError('MOBILE_OTP_VERIFY', failureReason);
        setErrorMessage(failureReason);
      }
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'An error occurred during verification.';
      logAuthError('MOBILE_OTP_VERIFY', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return;

    const trimmedEmail = email.trim().toLowerCase();

    if (!validateMobileForOtp()) {
      return;
    }

    if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsResending(true);

    try {
      logUserActivity(
        'AUTH',
        `Requesting email OTP resend for ${trimmedEmail} (${mobileNumber})`,
      );
      const result = await resendMobileOtp(mobileNumber, trimmedEmail, fullName);

      if (result.success) {
        setOtp('');
        setOtpSent(true);
        setExpirySeconds(OTP_EXPIRY_SECONDS);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);
        setSuccessMessage(`A fresh 6-digit OTP was sent to ${trimmedEmail}.`);
      } else {
        const failureReason =
          result.message || 'Failed to resend OTP. Please try again.';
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

  const sendBoxDisabled = isSendingOtp || (otpSent && resendCooldown > 0);

  useEffect(() => {
    handleVerifyRef.current = handleVerify;
  });

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
    >
      <AuroraBackground />
      <KeyboardAwareScrollView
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
            icon={<ArrowLeft size={20} color={colors.icon.primary} />}
            onPress={() => router.back()}
          />
          <Text style={[typography.h2, { color: colors.text.primary }]}>
            Verify Email
          </Text>
          <View style={{ width: 40 }} />
        </View>

        <View style={styles.contentWrapper}>
          <View style={[styles.compactHeader, { marginBottom: spacing.md }]}>
            <Text
              style={[
                typography.h2,
                { color: colors.text.primary, marginBottom: spacing.xs },
              ]}
            >
              Email Verification
            </Text>
            <Text
              style={[
                typography.caption,
                { color: colors.text.secondary, textAlign: 'center' },
              ]}
            >
              Enter your email address and tap Send OTP to verify your account
            </Text>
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

            {/* Email Input + Small Inline Send OTP Box */}
            <Text
              style={[
                typography.caption,
                {
                  color: colors.text.secondary,
                  fontWeight: '600',
                  letterSpacing: 0.6,
                  marginBottom: spacing.xs + 2,
                },
              ]}
            >
              EMAIL ADDRESS
            </Text>
            <View style={[styles.emailActionRow, { gap: spacing.sm }]}>
              <View
                style={[
                  styles.emailInputBox,
                  {
                    backgroundColor: colors.bg.secondary,
                    borderColor: colors.border.subtle,
                    borderRadius: radius.md,
                    paddingHorizontal: spacing.md,
                  },
                ]}
              >
                <Mail
                  size={17}
                  color={colors.icon.muted}
                  style={{ marginRight: spacing.xs + 2 }}
                />
                <TextInput
                  style={[
                    styles.emailTextInput,
                    typography.body,
                    { color: colors.text.primary },
                  ]}
                  placeholder="name@example.com"
                  placeholderTextColor={colors.text.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="send"
                  onSubmitEditing={handleSendOtp}
                  value={email}
                  onChangeText={(text) => {
                    setEmail(text);
                    if (otpSent) {
                      setOtpSent(false);
                      setOtp('');
                      setExpirySeconds(OTP_EXPIRY_SECONDS);
                      setResendCooldown(0);
                    }
                    if (errorMessage) setErrorMessage('');
                    if (successMessage) setSuccessMessage('');
                  }}
                />
              </View>

              <Pressable
                onPress={handleSendOtp}
                disabled={sendBoxDisabled}
                style={({ pressed }) => [
                  styles.sendOtpBox,
                  {
                    backgroundColor: sendBoxDisabled
                      ? colors.bg.secondary
                      : colors.accent.primary,
                    borderColor: sendBoxDisabled
                      ? colors.border.subtle
                      : colors.accent.primary,
                    borderRadius: radius.md,
                    opacity: pressed && !sendBoxDisabled ? 0.85 : 1,
                  },
                ]}
              >
                {isSendingOtp ? (
                  <ActivityIndicator size="small" color={colors.text.onAccent} />
                ) : (
                  <Text
                    style={[
                      typography.caption,
                      {
                        fontWeight: '700',
                        color: sendBoxDisabled
                          ? colors.text.muted
                          : colors.text.onAccent,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {otpSent && resendCooldown > 0
                      ? `${resendCooldown}s`
                      : 'Send OTP'}
                  </Text>
                )}
              </Pressable>
            </View>

            {/* 6-Digit OTP Boxes */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginTop: spacing.lg,
                marginBottom: spacing.xs,
              }}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color: colors.text.secondary,
                    fontWeight: '600',
                    letterSpacing: 0.6,
                  },
                ]}
              >
                6-DIGIT OTP CODE
              </Text>
              {otpSent ? (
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
                    Paste OTP
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View
              style={[styles.otpBoxesWrapper, { marginVertical: spacing.sm }]}
            >
              <View style={styles.otpBoxesContainer} pointerEvents="none">
                {[0, 1, 2, 3, 4, 5].map((index) => {
                  const char = otp[index] || '';
                  const isFocused = otpSent && otp.length === index;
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
                          opacity: otpSent ? 1 : 0.65,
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
                editable={otpSent}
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
              />
            </View>

            {otpSent ? (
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
            ) : null}

            <GradientButton
              label="Verify"
              loading={isVerifying}
              loadingLabel="Verifying OTP..."
              disabled={!otpSent || isVerifying || otp.length !== 6}
              onPress={() => handleVerify()}
              style={{ marginTop: spacing.lg }}
            />

            {otpSent ? (
              <View style={[styles.resendSection, { marginTop: spacing.xl }]}>
                <Text
                  style={[typography.body, { color: colors.text.secondary }]}
                >
                  {"Didn't receive the OTP? "}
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
                        Resend OTP
                      </Text>
                    )}
                  </Pressable>
                )}
              </View>
            ) : null}
          </GlassCard>
        </View>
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
  compactHeader: {
    alignItems: 'center',
    marginTop: 4,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
  },
  emailActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  emailInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    height: 50,
  },
  emailTextInput: {
    flex: 1,
    height: '100%',
  },
  sendOtpBox: {
    height: 50,
    minWidth: 88,
    paddingHorizontal: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
