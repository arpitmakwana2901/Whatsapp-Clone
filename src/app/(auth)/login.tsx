// src/app/(auth)/login.tsx
// Login screen for TAVRA - Authenticates via User ID or Mobile Number and Password

import React, { useEffect, useState } from 'react';
import {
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
  AtSign,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { useAuth } from '@/context/AuthContext';
import { loginUser } from '@/services/authService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import {
  logAuthError,
  logAuthSuccess,
  logUserActivity,
} from '@/utils/activityLogger';
import {
  MAX_MOBILE_DIGITS,
  validateSimMobileNumber,
} from '@/utils/phoneValidation';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { colors, radius, spacing, typography } = useAuroraTheme();

  // User ID or Mobile Number and Password are used for login
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Status & error states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [unverifiedUserId, setUnverifiedUserId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    logUserActivity('NAV', 'User opened Login screen');
  }, []);

  // Handle Login button press
  const handleLogin = async () => {
    Keyboard.dismiss();
    const trimmedIdentifier = identifier.trim();
    const hasPassword = Boolean(password.trim());

    logUserActivity('AUTH', 'User pressed "Log In" button', {
      identifierEntered: trimmedIdentifier || '[EMPTY]',
      passwordLength: password.length,
    });

    if (!trimmedIdentifier || !hasPassword) {
      const validationErr =
        'Please enter your User ID or Mobile Number, and Password.';
      logAuthError('LOGIN', validationErr);
      setErrorMessage(validationErr);
      return;
    }

    // If identifier looks like a phone number, enforce valid SIM mobile number rules
    if (/^(\+?\d[\d\s\-()]*)$/.test(trimmedIdentifier)) {
      const phoneCheck = validateSimMobileNumber(trimmedIdentifier, 'IN');
      if (!phoneCheck.valid) {
        const phoneErr =
          phoneCheck.message ||
          'Please enter an original, valid SIM mobile number (max 10 digits).';
        logAuthError('LOGIN', phoneErr);
        setErrorMessage(phoneErr);
        return;
      }
    }

    setErrorMessage('');
    setSuccessMessage('');
    setUnverifiedEmail(null);
    setUnverifiedUserId(null);
    setIsLoading(true);

    try {
      logUserActivity(
        'AUTH',
        `Submitting login credentials for "${trimmedIdentifier}"`,
      );
      const result = await loginUser(trimmedIdentifier, password);

      if (result.success && result.token && result.user) {
        setSuccessMessage('Login successful!');
        logAuthSuccess(
          'LOGIN',
          `User successfully authenticated: ${result.user.userId || trimmedIdentifier}`,
          { user: result.user, hasToken: true },
        );

        await login(result.token, {
          ...result.user,
          id: result.user.id || result.user._id,
          fullName: result.user.fullName || result.user.name || 'User',
          name: result.user.fullName || result.user.name || 'User',
          userId: result.user.userId,
          email: result.user.email,
          mobileNumber: result.user.mobileNumber,
          isEmailVerified: result.user.isEmailVerified,
        });

        logUserActivity('NAV', 'Redirecting user to Chats screen (Home)');
        router.replace('/' as any);
      } else {
        const failureReason =
          result.message || 'Invalid User ID / Mobile Number or password.';
        logAuthError('LOGIN', failureReason, {
          identifier: trimmedIdentifier,
          serverResult: result,
        });

        if (result.isEmailVerified === false) {
          setUnverifiedEmail(result.email || null);
          setUnverifiedUserId(result.userId || null);
        }

        setErrorMessage(failureReason);
      }
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred during login.';
      logAuthError('LOGIN', `Client Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateToRegister = () => {
    logUserActivity('INTERACTION', 'User clicked "Register here" link');
    router.push('/register' as any);
  };

  const handleNavigateToVerify = () => {
    if (unverifiedEmail) {
      router.push({
        pathname: '/verify-email' as any,
        params: {
          email: unverifiedEmail,
          userId: unverifiedUserId || identifier.trim().toLowerCase(),
        },
      });
    }
  };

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
            paddingTop: spacing.xxl,
            paddingBottom: spacing.huge,
          },
        ]}
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 100}
        extraHeight={130}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.header, { marginBottom: spacing.xxl }]}>
          <Text
            style={[
              typography.display,
              { color: colors.text.primary, marginBottom: spacing.xs },
            ]}
          >
            Welcome to TAVRA
          </Text>
          <Text
            style={[
              typography.body,
              { color: colors.text.secondary, textAlign: 'center' },
            ]}
          >
            Log in with your User ID or Mobile Number
          </Text>
        </View>

        <GlassCard elevated padding={spacing.xl} style={styles.formCard}>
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
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.status.error, lineHeight: 18 },
                  ]}
                >
                  {errorMessage}
                </Text>
                {unverifiedEmail ? (
                  <Pressable
                    onPress={handleNavigateToVerify}
                    style={{ marginTop: spacing.xs }}
                  >
                    <Text
                      style={[
                        typography.caption,
                        {
                          color: colors.accent.secondary,
                          fontWeight: '700',
                          textDecorationLine: 'underline',
                        },
                      ]}
                    >
                      Verify Email Now →
                    </Text>
                  </Pressable>
                ) : null}
              </View>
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
            User ID or Mobile Number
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
            <AtSign size={18} color={colors.text.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="Enter User ID or Mobile Number"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              value={identifier}
              onChangeText={(text) => {
                // Prevent typing more than 10 digits when entering a mobile number
                let nextText = text;
                if (/^\d+$/.test(text)) {
                  nextText = text.slice(0, MAX_MOBILE_DIGITS);
                } else if (/^\+91\d+$/.test(text)) {
                  nextText = text.slice(0, 3 + MAX_MOBILE_DIGITS);
                }
                setIdentifier(nextText);
                if (errorMessage) setErrorMessage('');
              }}
            />
          </View>
          <Text
            style={[
              typography.micro,
              {
                color: colors.text.muted,
                marginTop: spacing.xs,
                marginBottom: spacing.lg,
              },
            ]}
          >
            Log in with your registered User ID or Mobile Number
          </Text>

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
            Password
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
            <Lock size={18} color={colors.text.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="Enter your password"
              placeholderTextColor={colors.text.muted}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorMessage) setErrorMessage('');
              }}
            />
            <Pressable
              onPress={() => setShowPassword(!showPassword)}
              hitSlop={10}
              style={{ padding: spacing.xs }}
            >
              {showPassword ? (
                <Eye size={18} color={colors.text.secondary} />
              ) : (
                <EyeOff size={18} color={colors.text.secondary} />
              )}
            </Pressable>
          </View>

          <GradientButton
            label="Log In"
            loading={isLoading}
            loadingLabel="Logging In..."
            onPress={handleLogin}
            style={{ marginTop: spacing.xxl }}
          />

          <View style={[styles.footerRow, { marginTop: spacing.xl }]}>
            <Text style={[typography.body, { color: colors.text.secondary }]}>
              {"Don't have an account? "}
            </Text>
            <Pressable onPress={handleNavigateToRegister}>
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.accent.secondary },
                ]}
              >
                Register here
              </Text>
            </Pressable>
          </View>
        </GlassCard>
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
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
  },
  formCard: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  input: {
    flex: 1,
    paddingVertical: 13,
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderLeftWidth: 3,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
