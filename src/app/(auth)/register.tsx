// src/app/(auth)/register.tsx
// Registration Screen for WhatsApp Clone with Full Name, User ID, Password, and Confirm Password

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

import { checkUserIdAvailability } from '@/services/authService';
import { logAuthError, logUserActivity } from '@/utils/activityLogger';

export default function RegisterScreen() {
  const router = useRouter();

  // 4 Registration Fields (Email is entered on the next Email & OTP Verification Screen)
  const [fullName, setFullName] = useState('');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Password visibility states
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status & error states
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    logUserActivity('NAV', 'User opened Registration screen');
  }, []);

  // Validation function
  const validateForm = (): string | null => {
    const trimmedFullName = fullName.trim();
    const trimmedUserId = userId.trim();

    if (!trimmedFullName) {
      return 'Please enter your Full Name.';
    }
    if (!trimmedUserId) {
      return 'Please choose a User ID (Username).';
    }
    // Username regex: 3-30 alphanumeric or underscores
    const userIdRegex = /^[a-zA-Z0-9_]{3,30}$/;
    if (!userIdRegex.test(trimmedUserId)) {
      return 'User ID must be 3-30 characters long and contain only letters, numbers, and underscores.';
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

  // Submit Registration and proceed to Email & OTP Screen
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

    setErrorMessage('');
    setIsLoading(true);

    try {
      logUserActivity('AUTH', `Checking User ID availability for "${trimmedUserId}"`);

      // Check whether the User ID is already taken in database
      const checkResult = await checkUserIdAvailability(trimmedUserId);
      if (!checkResult.available) {
        const errorMsg = checkResult.message || 'User ID is already taken. Please choose a different User ID.';
        setErrorMessage(errorMsg);
        logAuthError('SIGNUP', errorMsg);
        setIsLoading(false);
        return;
      }

      // User ID is available; proceed to Email & OTP Verification screen
      logUserActivity('NAV', `Navigating to Email & OTP screen for "${trimmedUserId}"`);
      router.push({
        pathname: '/verify-email' as any,
        params: {
          fullName: trimmedFullName,
          userId: trimmedUserId,
          password: password,
        },
      });
    } catch (error: any) {
      const clientError = error?.message || 'An unexpected error occurred.';
      logAuthError('SIGNUP', `Client Exception: ${clientError}`);
      setErrorMessage(clientError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateToLogin = () => {
    logUserActivity('INTERACTION', 'User clicked "Already have an account? Log in"');
    router.replace('/login' as any);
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
        {/* Header */}
          <View style={styles.header}>
            <View style={styles.brandIconWrapper}>
              <Ionicons name="chatbubbles" size={38} color="#008069" />
            </View>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Sign up with WhatsApp Clone to connect with friends
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            {/* Error Message Box */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={20} color="#D32F2F" style={styles.msgIcon} />
                <Text style={styles.errorText}>{errorMessage}</Text>
              </View>
            ) : null}

            {/* 1. Full Name */}
            <Text style={styles.label}>Full Name</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="person-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. John Doe"
                placeholderTextColor="#8696A0"
                autoCapitalize="words"
                value={fullName}
                onChangeText={(text) => {
                  setFullName(text);
                  if (errorMessage) setErrorMessage('');
                }}
              />
            </View>

            {/* 2. User ID (Unique Username) */}
            <Text style={styles.label}>User ID (Unique Username)</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="at-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="e.g. john_doe (letters, numbers, _)"
                placeholderTextColor="#8696A0"
                autoCapitalize="none"
                autoCorrect={false}
                value={userId}
                onChangeText={(text) => {
                  setUserId(text.toLowerCase().replace(/[^a-z0-9_]/g, ''));
                  if (errorMessage) setErrorMessage('');
                }}
              />
            </View>
            <Text style={styles.helperText}>Used for login and identifying your account</Text>

            {/* 3. Password */}
            <Text style={styles.label}>Password</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="lock-closed-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="At least 6 characters"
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

            {/* 4. Confirm Password */}
            <Text style={styles.label}>Confirm Password</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#667781" style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Repeat your password"
                placeholderTextColor="#8696A0"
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
                style={styles.eyeButton}
              >
                <Ionicons
                  name={showConfirmPassword ? 'eye-outline' : 'eye-off-outline'}
                  size={20}
                  color="#667781"
                />
              </Pressable>
            </View>

            {/* Register Button */}
            <Pressable
              style={({ pressed }) => [
                styles.button,
                pressed && styles.buttonPressed,
                isLoading && styles.buttonDisabled,
              ]}
              onPress={handleRegister}
              disabled={isLoading}
            >
              {isLoading ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#FFFFFF" size="small" />
                  <Text style={styles.loadingText}>Checking details...</Text>
                </View>
              ) : (
                <Text style={styles.buttonText}>Register</Text>
              )}
            </Pressable>

            {/* Link to Login */}
            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Already have an account? </Text>
              <Pressable onPress={handleNavigateToLogin}>
                <Text style={styles.footerLink}>Log in</Text>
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
    paddingTop: 20,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  brandIconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#E7F7F0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#008069',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: '#667781',
    textAlign: 'center',
    paddingHorizontal: 16,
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
    paddingVertical: 12,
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
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 10,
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
