// src/app/(auth)/login.tsx
// Login screen for WhatsApp Clone - Authenticates ONLY via User ID and Password

import React, { useEffect, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';

import { useAuth } from '@/context/AuthContext';
import { loginUser } from '@/services/authService';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  // ONLY User ID and Password are used for login
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Status & error states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    logUserActivity('NAV', 'User opened Login screen');
  }, []);

  // Handle Login button press
  const handleLogin = async () => {
    Keyboard.dismiss();
    const trimmedUserId = userId.trim().toLowerCase();
    const hasPassword = Boolean(password.trim());

    logUserActivity('AUTH', 'User pressed "Log In" button', {
      userIdEntered: trimmedUserId || '[EMPTY]',
      passwordLength: password.length,
    });

    // 1. Validation: check if fields are provided
    if (!trimmedUserId || !hasPassword) {
      const validationErr = 'Please enter both your User ID and Password.';
      logAuthError('LOGIN', validationErr);
      setErrorMessage(validationErr);
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setUnverifiedEmail(null);
    setIsLoading(true);

    try {
      // 2. Call backend login API with User ID and Password ONLY
      logUserActivity('AUTH', `Submitting login credentials for User ID "${trimmedUserId}"`);
      const result = await loginUser(trimmedUserId, password);

      if (result.success && result.token && result.user) {
        setSuccessMessage('Login successful!');
        logAuthSuccess('LOGIN', `User successfully authenticated: ${trimmedUserId}`, {
          user: result.user,
          hasToken: true,
        });

        // 3. Save token and user in AuthContext and SecureStore
        await login(result.token, {
          id: result.user.id || result.user._id,
          fullName: result.user.fullName || result.user.name || 'User',
          name: result.user.fullName || result.user.name || 'User',
          userId: result.user.userId,
          email: result.user.email,
          isEmailVerified: result.user.isEmailVerified,
        });

        logUserActivity('NAV', 'Redirecting user to Chats screen (Home)');
        router.replace('/' as any);
      } else {
        const failureReason = result.message || 'Invalid User ID or password.';
        logAuthError('LOGIN', failureReason, {
          userId: trimmedUserId,
          serverResult: result,
        });

        // Check if blocked due to unverified email
        if (result.isEmailVerified === false) {
          setUnverifiedEmail(result.email || null);
        }

        setErrorMessage(failureReason);
      }
    } catch (error: any) {
      const clientError = error?.message || 'An unexpected error occurred during login.';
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
          userId: userId.trim().toLowerCase(),
        },
      });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAwareScrollView
        contentContainerStyle={styles.scrollContent}
        enableOnAndroid={true}
        enableAutomaticScroll={true}
        extraScrollHeight={Platform.OS === 'ios' ? 40 : 100}
        extraHeight={130}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* WhatsApp Brand Header */}
          <View style={styles.header}>
            <View style={styles.brandIconWrapper}>
              <Ionicons name="chatbubble-ellipses" size={42} color="#008069" />
            </View>
            <Text style={styles.title}>Welcome to WhatsApp</Text>
            <Text style={styles.subtitle}>
              Log in with your User ID and Password
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            {/* Error Message Box */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={20} color="#D32F2F" style={styles.msgIcon} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.errorText}>{errorMessage}</Text>
                  {unverifiedEmail ? (
                    <Pressable
                      onPress={handleNavigateToVerify}
                      style={styles.verifyNowButton}
                    >
                      <Text style={styles.verifyNowText}>Verify Email Now →</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {/* Success Message Box */}
            {successMessage ? (
              <View style={styles.successBox}>
                <Ionicons name="checkmark-circle" size={20} color="#2E7D32" style={styles.msgIcon} />
                <Text style={styles.successText}>{successMessage}</Text>
              </View>
            ) : null}

            {/* 1. User ID (Username) */}
            <Text style={styles.label}>User ID (Username)</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="at-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter your unique User ID"
                placeholderTextColor="#8696A0"
                autoCapitalize="none"
                autoCorrect={false}
                value={userId}
                onChangeText={(text) => {
                  setUserId(text);
                  if (errorMessage) setErrorMessage('');
                }}
              />
            </View>
            <Text style={styles.helperText}>Enter your registered User ID (not your email)</Text>

            {/* 2. Password */}
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor="#8696A0"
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
                style={styles.eyeButton}
              >
                <Ionicons
                  name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color="#667781"
                />
              </Pressable>
            </View>

            {/* Login Button */}
            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                isLoading && styles.buttonDisabled,
              ]}
              onPress={handleLogin}
              disabled={isLoading}
            >
              {isLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.loadingText}>Logging In...</Text>
                </View>
              ) : (
                <Text style={styles.buttonText}>Log In</Text>
              )}
            </Pressable>

            {/* Link to Register */}
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>{"Don't have an account? "}</Text>
              <Pressable onPress={handleNavigateToRegister}>
                <Text style={styles.footerLink}>Register here</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAwareScrollView>
      </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 28,
  },
  brandIconWrapper: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#E7F7F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 25,
    fontWeight: '700',
    color: '#008069',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#667781',
    textAlign: 'center',
  },
  form: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#111B21',
    marginBottom: 6,
    marginTop: 14,
  },
  helperText: {
    fontSize: 11,
    color: '#8696A0',
    marginTop: 4,
    marginLeft: 2,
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
    paddingVertical: 13,
    fontSize: 15,
    color: '#111B21',
  },
  eyeButton: {
    padding: 6,
  },
  button: {
    backgroundColor: '#008069',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 26,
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
    letterSpacing: 0.3,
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
    alignItems: 'flex-start',
    backgroundColor: '#FFEBEE',
    padding: 12,
    borderRadius: 8,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: '#D32F2F',
  },
  msgIcon: {
    marginRight: 8,
    marginTop: 1,
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  verifyNowButton: {
    marginTop: 6,
    alignSelf: 'flex-start',
  },
  verifyNowText: {
    color: '#008069',
    fontSize: 13,
    fontWeight: '700',
    textDecorationLine: 'underline',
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
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: {
    fontSize: 14,
    color: '#667781',
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#008069',
  },
});
