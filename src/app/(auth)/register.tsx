// src/app/(auth)/register.tsx
// Registration Screen for TAVRA with Full Name, User ID, Password, and Confirm Password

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
import { Image } from 'expo-image';
import {
  AlertCircle,
  AtSign,
  Eye,
  EyeOff,
  Lock,
  Phone,
  ShieldCheck,
  User,
} from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { checkUserIdAvailability } from '@/services/authService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { GlassCard } from '@/components/ui/GlassCard';
import { GradientButton } from '@/components/ui/GradientButton';
import { logAuthError, logUserActivity } from '@/utils/activityLogger';

export default function RegisterScreen() {
  const router = useRouter();
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();

  const [fullName, setFullName] = useState('');
  const [userId, setUserId] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    logUserActivity('NAV', 'User opened Registration screen');
  }, []);

  const validateForm = (): string | null => {
    const trimmedFullName = fullName.trim();
    const trimmedUserId = userId.trim();
    const normalizedMobile = mobileNumber.trim().replace(/[\s\-().]/g, '');

    if (!trimmedFullName) {
      return 'Please enter your Full Name.';
    }
    if (!trimmedUserId) {
      return 'Please choose a User ID (Username).';
    }
    const userIdRegex = /^[a-zA-Z0-9_]{3,30}$/;
    if (!userIdRegex.test(trimmedUserId)) {
      return 'User ID must be 3-30 characters long and contain only letters, numbers, and underscores.';
    }
    if (!normalizedMobile) {
      return 'Please enter your Mobile Number.';
    }
    if (!/^\+?\d{10,15}$/.test(normalizedMobile)) {
      return 'Please enter a valid mobile number (10 to 15 digits).';
    }
    if (!password) {
      return 'Please enter a Password.';
    }
    if (password.length < 6) {
      return 'Password must be at least 6 characters long.';
    }
    if (!confirmPassword) {
      return 'Please confirm your Password.';
    }
    if (password !== confirmPassword) {
      return 'Password and Confirm Password do not match.';
    }

    return null;
  };

  const handleRegister = async () => {
    Keyboard.dismiss();
    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      logAuthError('SIGNUP', validationError);
      return;
    }

    const trimmedFullName = fullName.trim();
    const trimmedUserId = userId.trim().toLowerCase();
    const normalizedMobile = mobileNumber.trim().replace(/[\s\-().]/g, '');

    setErrorMessage('');
    setIsLoading(true);

    try {
      logUserActivity(
        'AUTH',
        `Checking User ID availability for "${trimmedUserId}"`,
      );

      const checkResult = await checkUserIdAvailability(trimmedUserId);
      if (!checkResult.available) {
        const errorMsg =
          checkResult.message ||
          'User ID is already taken. Please choose a different User ID.';
        setErrorMessage(errorMsg);
        logAuthError('SIGNUP', errorMsg);
        setIsLoading(false);
        return;
      }

      logUserActivity(
        'NAV',
        `Navigating to Email & OTP screen for "${trimmedUserId}"`,
      );
      router.push({
        pathname: '/verify-email' as any,
        params: {
          fullName: trimmedFullName,
          userId: trimmedUserId,
          mobileNumber: normalizedMobile,
          password: password,
        },
      });
    } catch (error: unknown) {
      const clientError =
        error instanceof Error
          ? error.message
          : 'An unexpected error occurred.';
      logAuthError('SIGNUP', `Client Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateToLogin = () => {
    logUserActivity(
      'INTERACTION',
      'User clicked "Already have an account? Log in"',
    );
    router.replace('/login' as any);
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
            paddingTop: spacing.xl,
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
        <View style={[styles.header, { marginBottom: spacing.xl }]}>
          <View
            style={[
              styles.brandIconWrapper,
              shadows.glow,
              {
                borderRadius: radius.xl,
                marginBottom: spacing.md,
                borderWidth: 1,
                borderColor: colors.border.medium,
                overflow: 'hidden',
              },
            ]}
          >
            <Image
              source={require('@/assets/app_icon.png')}
              style={styles.brandIconImage}
              contentFit="cover"
            />
          </View>
          <Text
            style={[
              typography.h1,
              { color: colors.text.primary, marginBottom: spacing.xs },
            ]}
          >
            Create Account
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
            Sign up with TAVRA to connect with friends
          </Text>
        </View>

        <GlassCard elevated padding={spacing.xl} style={styles.formCard}>
          {errorMessage ? (
            <View
              style={[
                styles.errorBox,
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
                  { color: colors.status.error, flex: 1, lineHeight: 18 },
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
            Full Name
          </Text>
          <View
            style={[
              styles.inputContainer,
              {
                backgroundColor: colors.bg.secondary,
                borderColor: colors.border.subtle,
                borderRadius: radius.md,
                paddingHorizontal: spacing.md,
                marginBottom: spacing.md,
                gap: spacing.sm,
              },
            ]}
          >
            <User size={18} color={colors.text.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="e.g. John Doe"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="words"
              value={fullName}
              onChangeText={(text) => {
                setFullName(text);
                if (errorMessage) setErrorMessage('');
              }}
            />
          </View>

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
            User ID (Unique Username)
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
              placeholder="e.g. john_doe (letters, numbers, _)"
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              value={userId}
              onChangeText={(text) => {
                setUserId(text.toLowerCase().replace(/[^a-z0-9_]/g, ''));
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
                marginBottom: spacing.md,
              },
            ]}
          >
            Used for login and identifying your account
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
            Mobile Number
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
            <Phone size={18} color={colors.text.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="e.g. +91 98765 43210"
              placeholderTextColor={colors.text.muted}
              keyboardType="phone-pad"
              autoCapitalize="none"
              autoCorrect={false}
              value={mobileNumber}
              onChangeText={(text) => {
                setMobileNumber(text.replace(/[^0-9+\s\-()]/g, ''));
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
                marginBottom: spacing.md,
              },
            ]}
          >
            Required — can also be used to log in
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
                marginBottom: spacing.md,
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
              placeholder="At least 6 characters"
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
            Confirm Password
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
            <ShieldCheck size={18} color={colors.text.muted} />
            <TextInput
              style={[
                typography.body,
                styles.input,
                { color: colors.text.primary },
              ]}
              placeholder="Repeat your password"
              placeholderTextColor={colors.text.muted}
              secureTextEntry={!showConfirmPassword}
              autoCapitalize="none"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errorMessage) setErrorMessage('');
              }}
            />
            <Pressable
              onPress={() => setShowConfirmPassword(!showConfirmPassword)}
              hitSlop={10}
              style={{ padding: spacing.xs }}
            >
              {showConfirmPassword ? (
                <Eye size={18} color={colors.text.secondary} />
              ) : (
                <EyeOff size={18} color={colors.text.secondary} />
              )}
            </Pressable>
          </View>

          <GradientButton
            label="Register"
            loading={isLoading}
            loadingLabel="Checking details..."
            onPress={handleRegister}
            style={{ marginTop: spacing.xxl }}
          />

          <View style={[styles.footerRow, { marginTop: spacing.xl }]}>
            <Text style={[typography.body, { color: colors.text.secondary }]}>
              Already have an account?{' '}
            </Text>
            <Pressable onPress={handleNavigateToLogin}>
              <Text
                style={[
                  typography.bodySemiBold,
                  { color: colors.accent.secondary },
                ]}
              >
                Log in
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
  brandIconWrapper: {
    width: 68,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandIconImage: {
    width: '100%',
    height: '100%',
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
    paddingVertical: 12,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderLeftWidth: 3,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
