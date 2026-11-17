// src/app/(auth)/verify-email.tsx
// Email Input & 6-Digit OTP Verification Screen with Keyboard-Aware Dynamic Layout

import React, { useEffect, useRef, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { useAuth } from '@/context/AuthContext';
import {
  registerUser,
  resendVerificationOtp,
  verifyEmailOtp,
} from '@/services/authService';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

const OTP_EXPIRY_SECONDS = 300; // 5 minutes
const RESEND_COOLDOWN_SECONDS = 60; // 60 seconds

export default function VerifyEmailScreen() {
  const router = useRouter();
  const { login } = useAuth();

  const params = useLocalSearchParams<{
    fullName?: string;
    userId?: string;
    password?: string;
    email?: string;
  }>();

  const fullName = params.fullName || 'User';
  const userId = params.userId || '';
  const initialPassword = params.password || '';

  // Email state
  const [email, setEmail] = useState(params.email || '');
  const [isOtpSent, setIsOtpSent] = useState(Boolean(params.email));
  const [isSendingOtp, setIsSendingOtp] = useState(false);

  // OTP Input State (6 digits)
  const [otp, setOtp] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);

  // Timers: 5-minute expiry countdown & 60-second resend cooldown
  const [expirySeconds, setExpirySeconds] = useState(OTP_EXPIRY_SECONDS);
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  // Status & error messages
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState(
    params.email ? 'A 6-digit verification code has been sent to your email.' : ''
  );

  const otpInputRef = useRef<any>(null);
  const scrollViewRef = useRef<any>(null);

  const scrollToTop = () => {
    if (scrollViewRef.current?.scrollToPosition) {
      scrollViewRef.current.scrollToPosition(0, 0, true);
    } else if (scrollViewRef.current?.scrollTo) {
      scrollViewRef.current.scrollTo({ y: 0, animated: true });
    }
  };

  // Countdown timer effect
  useEffect(() => {
    if (!isOtpSent) return;

    const timer = setInterval(() => {
      setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [isOtpSent]);

  // Format seconds to MM:SS
  const formatTime = (totalSeconds: number): string => {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  // STEP 1: Send OTP to Email
  const handleSendOtp = async () => {
    Keyboard.dismiss();

    const trimmedEmail = email.trim().toLowerCase();

    // Validation: check if original email is entered
    if (!trimmedEmail) {
      setErrorMessage('Email not found. Please enter your original email address.');
      logAuthError('SIGNUP', 'Email not found: User clicked OTP without entering an email address');
      return;
    }

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage('Email not found. Please enter a valid, original email address.');
      logAuthError('SIGNUP', `Email not found: Invalid pattern "${trimmedEmail}"`);
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsSendingOtp(true);

    try {
      logUserActivity('AUTH', `Requesting OTP dispatch for email: ${trimmedEmail} (@${userId})`);

      const result = await registerUser(
        fullName,
        userId,
        trimmedEmail,
        initialPassword
      );

      if (result.success) {
        logAuthSuccess('SIGNUP', `OTP sent successfully to ${trimmedEmail}`);
        setIsOtpSent(true);
        setSuccessMessage(`Verification code sent to ${trimmedEmail}`);
        setExpirySeconds(OTP_EXPIRY_SECONDS);
        setResendCooldown(RESEND_COOLDOWN_SECONDS);

        // Smoothly scroll to top so OTP boxes and verify button are in prime view
        setTimeout(() => {
          scrollToTop();
          otpInputRef.current?.focus();
        }, 300);
      } else {
        const failureReason = result.message || 'Failed to send verification code. Please try again.';
        logAuthError('SIGNUP', failureReason);
        setErrorMessage(failureReason);
      }
    } catch (error: any) {
      const clientError = error?.message || 'An unexpected error occurred while sending OTP.';
      logAuthError('SIGNUP', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsSendingOtp(false);
    }
  };

  // STEP 2: Verify OTP
  const handleVerify = async (codeToVerify?: string) => {
    Keyboard.dismiss();

    const code = (codeToVerify ?? otp).trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      setErrorMessage('Email not found. Please enter your original email address.');
      return;
    }

    if (code.length !== 6) {
      setErrorMessage('Please enter the complete 6-digit verification code.');
      return;
    }

    if (expirySeconds === 0) {
      setErrorMessage('Verification code has expired. Please tap Resend Code.');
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

        setSuccessMessage('Email verified successfully! Welcome to WhatsApp.');

        // Activate user session in AuthContext & SecureStore
        await login(result.token, {
          id: result.user.id || result.user._id,
          fullName: result.user.fullName || result.user.name || fullName,
          name: result.user.fullName || result.user.name || fullName,
          userId: result.user.userId || userId,
          email: result.user.email || trimmedEmail,
          isEmailVerified: true,
        });

        // Navigate to the main Chats screen
        setTimeout(() => {
          router.replace('/' as any);
        }, 800);
      } else {
        const failureReason = result.message || 'Incorrect verification code. Please try again.';
        logAuthError('VERIFY_EMAIL', failureReason);
        setErrorMessage(failureReason);
      }
    } catch (error: any) {
      const clientError = error?.message || 'An error occurred during verification.';
      logAuthError('VERIFY_EMAIL', `Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsVerifying(false);
    }
  };

  // Resend OTP
  const handleResend = async () => {
    if (resendCooldown > 0 || isResending) return;

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail) {
      setErrorMessage('Email not found. Please enter your original email address first.');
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
        const failureReason = result.message || 'Failed to resend code. Please try again.';
        setErrorMessage(failureReason);
        if (result.retryAfter) {
          setResendCooldown(result.retryAfter);
        }
      }
    } catch (error: any) {
      setErrorMessage(error?.message || 'Failed to resend verification code.');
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
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAwareScrollView
        ref={scrollViewRef}
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 120}
        extraHeight={130}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
            {/* Top Bar with Back Button */}
            <View style={styles.topBar}>
              <Pressable
                onPress={() => router.back()}
                style={styles.backButton}
                hitSlop={12}
              >
                <Ionicons name="arrow-back" size={24} color="#111B21" />
              </Pressable>
              <Text style={styles.topBarTitle}>
                {isOtpSent ? 'Verify Code' : 'Email Verification'}
              </Text>
              <View style={{ width: 24 }} />
            </View>

            {/* STAGE 1: Email Entry (Visible before OTP is sent) */}
            {!isOtpSent ? (
              <View style={styles.contentWrapper}>
                {/* Header */}
                <View style={styles.header}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="mail-unread" size={38} color="#008069" />
                  </View>
                  <Text style={styles.title}>Verify Your Email</Text>
                  <Text style={styles.instruction}>
                    Enter your original email address to receive your 6-digit OTP code
                  </Text>
                  {userId ? (
                    <View style={styles.userBadge}>
                      <Ionicons name="person-circle-outline" size={16} color="#008069" />
                      <Text style={styles.userBadgeText}>Registering as @{userId}</Text>
                    </View>
                  ) : null}
                </View>

                {/* Messages */}
                {errorMessage ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={20} color="#D32F2F" style={styles.msgIcon} />
                    <Text style={styles.errorText}>{errorMessage}</Text>
                  </View>
                ) : null}

                {/* Email Address Input */}
                <Text style={styles.label}>Email Address</Text>
                <View style={styles.inputContainer}>
                  <Ionicons name="mail-outline" size={20} color="#667781" style={styles.inputIcon} />
                  <TextInput
                    style={styles.input}
                    placeholder="example@mail.com"
                    placeholderTextColor="#8696A0"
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

                {/* Send OTP Button */}
                <Pressable
                  style={({ pressed }) => [
                    styles.button,
                    pressed && styles.buttonPressed,
                    isSendingOtp && styles.buttonDisabled,
                  ]}
                  onPress={handleSendOtp}
                  disabled={isSendingOtp}
                >
                  {isSendingOtp ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.loadingText}>Sending OTP...</Text>
                    </View>
                  ) : (
                    <View style={styles.loadingRow}>
                      <Ionicons name="paper-plane-outline" size={18} color="#FFFFFF" />
                      <Text style={[styles.buttonText, { marginLeft: 8 }]}>Send OTP Code</Text>
                    </View>
                  )}
                </Pressable>
              </View>
            ) : (
              /* STAGE 2: OTP Verification (Clean, compact, and completely visible above keyboard) */
              <View style={styles.contentWrapper}>
                {/* Compact Header with Email Confirmation Pill */}
                <View style={styles.compactHeader}>
                  <View style={styles.smallIconCircle}>
                    <Ionicons name="shield-checkmark" size={26} color="#008069" />
                  </View>
                  <Text style={styles.compactTitle}>Enter 6-Digit Code</Text>

                  {/* Email Pill with Edit Button */}
                  <View style={styles.emailPillContainer}>
                    <Ionicons name="mail" size={15} color="#008069" style={{ marginRight: 6 }} />
                    <Text style={styles.emailPillText} numberOfLines={1}>
                      {email}
                    </Text>
                    <Pressable
                      onPress={handleEditEmail}
                      style={styles.editBtn}
                      hitSlop={8}
                    >
                      <Text style={styles.editBtnText}>Edit</Text>
                    </Pressable>
                  </View>
                </View>

                {/* Messages */}
                {errorMessage ? (
                  <View style={styles.errorBox}>
                    <Ionicons name="alert-circle" size={20} color="#D32F2F" style={styles.msgIcon} />
                    <Text style={styles.errorText}>{errorMessage}</Text>
                  </View>
                ) : null}

                {successMessage ? (
                  <View style={styles.successBox}>
                    <Ionicons name="checkmark-circle" size={20} color="#2E7D32" style={styles.msgIcon} />
                    <Text style={styles.successText}>{successMessage}</Text>
                  </View>
                ) : null}

                {/* OTP Boxes Wrapper with Direct Overlay Input */}
                <View style={styles.otpBoxesWrapper}>
                  {/* Visual 6 boxes */}
                  <View style={styles.otpBoxesContainer} pointerEvents="none">
                    {[0, 1, 2, 3, 4, 5].map((index) => {
                      const char = otp[index] || '';
                      const isFocused = otp.length === index;
                      return (
                        <View
                          key={index}
                          style={[
                            styles.otpBox,
                            isFocused && styles.otpBoxFocused,
                            Boolean(char) && styles.otpBoxFilled,
                          ]}
                        >
                          <Text style={styles.otpChar}>{char}</Text>
                        </View>
                      );
                    })}
                  </View>

                  {/* Real Number-Pad TextInput Overlaid Directly on the Boxes */}
                  <TextInput
                    ref={otpInputRef}
                    style={styles.realOtpInputOverlay}
                    keyboardType="number-pad"
                    maxLength={6}
                    value={otp}
                    onChangeText={(text) => {
                      const numeric = text.replace(/[^0-9]/g, '');
                      setOtp(numeric);
                      if (errorMessage) setErrorMessage('');
                      if (numeric.length === 6) {
                        handleVerify(numeric);
                      }
                    }}
                    caretHidden={true}
                    autoFocus
                  />
                </View>

                {/* Expiry Timer */}
                <View style={styles.timerRow}>
                  <Ionicons
                    name="time-outline"
                    size={16}
                    color={expirySeconds > 30 ? '#667781' : '#D32F2F'}
                  />
                  <Text
                    style={[
                      styles.timerText,
                      expirySeconds <= 30 && styles.timerTextWarning,
                    ]}
                  >
                    Code expires in: {formatTime(expirySeconds)}
                  </Text>
                </View>

                {/* Verify Button */}
                <Pressable
                  style={({ pressed }) => [
                    styles.button,
                    pressed && styles.buttonPressed,
                    (isVerifying || otp.length !== 6) && styles.buttonDisabled,
                  ]}
                  onPress={() => handleVerify()}
                  disabled={isVerifying || otp.length !== 6}
                >
                  {isVerifying ? (
                    <View style={styles.loadingRow}>
                      <ActivityIndicator color="#FFFFFF" size="small" />
                      <Text style={styles.loadingText}>Verifying Code...</Text>
                    </View>
                  ) : (
                    <Text style={styles.buttonText}>Verify & Complete Registration</Text>
                  )}
                </Pressable>

                {/* Resend OTP Section */}
                <View style={styles.resendSection}>
                  <Text style={styles.resendPrompt}>{"Didn't receive the email? "}</Text>
                  {resendCooldown > 0 ? (
                    <Text style={styles.cooldownText}>
                      Resend in {resendCooldown}s
                    </Text>
                  ) : (
                    <Pressable
                      onPress={handleResend}
                      disabled={isResending}
                      hitSlop={8}
                    >
                      {isResending ? (
                        <ActivityIndicator size="small" color="#008069" />
                      ) : (
                        <Text style={styles.resendLink}>Resend Code</Text>
                      )}
                    </Pressable>
                  )}
                </View>
              </View>
            )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    marginBottom: 4,
  },
  backButton: {
    padding: 6,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111B21',
  },
  contentWrapper: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  header: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E7F7F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111B21',
    marginBottom: 6,
  },
  instruction: {
    fontSize: 14,
    color: '#667781',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  userBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E7F7F0',
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 20,
    marginTop: 10,
  },
  userBadgeText: {
    color: '#008069',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 4,
  },
  compactHeader: {
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 12,
  },
  smallIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E7F7F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  compactTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111B21',
    marginBottom: 8,
  },
  emailPillContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F2F5',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E9EDEF',
    maxWidth: '92%',
  },
  emailPillText: {
    color: '#111B21',
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
  },
  editBtn: {
    marginLeft: 8,
    backgroundColor: '#008069',
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 12,
  },
  editBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111B21',
    marginBottom: 6,
    marginTop: 10,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F2F5',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E9EDEF',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111B21',
  },
  button: {
    backgroundColor: '#008069',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
    shadowColor: '#008069',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.18,
    shadowRadius: 4,
    elevation: 2,
  },
  buttonPressed: {
    opacity: 0.88,
  },
  buttonDisabled: {
    backgroundColor: '#7EBCA8',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  loadingText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
    marginLeft: 10,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#D32F2F',
  },
  msgIcon: {
    marginRight: 8,
  },
  errorText: {
    flex: 1,
    color: '#D32F2F',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E8F5E9',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
  },
  successText: {
    flex: 1,
    color: '#2E7D32',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  otpBoxesWrapper: {
    position: 'relative',
    marginVertical: 10,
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
    width: 48,
    height: 56,
    borderRadius: 10,
    backgroundColor: '#F0F2F5',
    borderWidth: 1.5,
    borderColor: '#E9EDEF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFocused: {
    borderColor: '#008069',
    backgroundColor: '#FFFFFF',
    shadowColor: '#008069',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 2,
  },
  otpBoxFilled: {
    borderColor: '#008069',
    backgroundColor: '#F8FFF9',
  },
  otpChar: {
    fontSize: 24,
    fontWeight: '700',
    color: '#111B21',
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  timerText: {
    fontSize: 13,
    color: '#667781',
    marginLeft: 6,
    fontWeight: '500',
  },
  timerTextWarning: {
    color: '#D32F2F',
    fontWeight: '600',
  },
  resendSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  resendPrompt: {
    fontSize: 14,
    color: '#667781',
  },
  resendLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#008069',
  },
  cooldownText: {
    fontSize: 14,
    color: '#8696A0',
    fontWeight: '500',
  },
});
