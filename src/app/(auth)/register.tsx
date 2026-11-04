// src/app/(auth)/register.tsx
// Register screen for WhatsApp Clone with comprehensive activity & error logging

import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { registerUser } from '@/services/authService';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

export default function RegisterScreen() {
  const router = useRouter();

  // Local state for input fields and UI status
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Log screen view on mount
  useEffect(() => {
    logUserActivity('NAV', 'User opened Register screen');
  }, []);

  // Handle Register button press
  const handleRegister = async () => {
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    logUserActivity('AUTH', 'User pressed "Register" button', {
      name: trimmedName || '[EMPTY]',
      email: trimmedEmail || '[EMPTY]',
      passwordLength: password.length,
      confirmPasswordLength: confirmPassword.length,
    });

    // 1. Validation: check if fields are empty
    if (!trimmedName || !trimmedEmail || !password || !confirmPassword) {
      const emptyFieldsErr = 'Please fill in all fields.';
      logAuthError('SIGNUP', emptyFieldsErr, {
        nameProvided: Boolean(trimmedName),
        emailProvided: Boolean(trimmedEmail),
        passwordProvided: Boolean(password),
        confirmPasswordProvided: Boolean(confirmPassword),
      });
      setErrorMessage(emptyFieldsErr);
      return;
    }

    // 2. Validation: check password match
    if (password !== confirmPassword) {
      const mismatchErr = 'Passwords do not match.';
      logAuthError('SIGNUP', mismatchErr, {
        passwordLength: password.length,
        confirmPasswordLength: confirmPassword.length,
      });
      setErrorMessage(mismatchErr);
      return;
    }

    // 3. Validation: minimum password length
    if (password.length < 6) {
      const lengthErr = 'Password must be at least 6 characters long.';
      logAuthError('SIGNUP', lengthErr, {
        providedLength: password.length,
        requiredMinLength: 6,
      });
      setErrorMessage(lengthErr);
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
      // 4. Call backend registration API
      logUserActivity('AUTH', `Sending registration payload for ${trimmedName} (${trimmedEmail})`);
      const result = await registerUser(trimmedName, trimmedEmail, password);

      if (result.success) {
        setSuccessMessage('Account created successfully! Redirecting to login...');
        logAuthSuccess('SIGNUP', `Account registered successfully for ${trimmedEmail}`, {
          user: result.user,
          message: result.message,
        });

        // Wait 1.5 seconds so user can see success message, then redirect to login
        setTimeout(() => {
          logUserActivity('NAV', 'Redirecting from successful Registration to Login screen');
          router.replace('/login' as any);
        }, 1500);
      } else {
        const failureReason = result.message || 'Registration failed. Try a different email.';
        logAuthError('SIGNUP', failureReason, {
          email: trimmedEmail,
          serverResult: result,
        });
        setErrorMessage(failureReason);
      }
    } catch (error: any) {
      const clientError = error?.message || 'An unexpected error occurred during registration.';
      logAuthError('SIGNUP', `Client Exception: ${clientError}`, {
        email: trimmedEmail,
        stack: error?.stack,
      });
      setErrorMessage(clientError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateToLogin = () => {
    logUserActivity('INTERACTION', 'User clicked "Already have an account? Log in" link');
    router.replace('/login' as any);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.keyboardContainer}
      >
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>
              Sign up to connect with friends and family
            </Text>
          </View>

          {/* Form */}
          <View style={styles.form}>
            {/* Error Message */}
            {errorMessage ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>⚠️ {errorMessage}</Text>
              </View>
            ) : null}

            {/* Success Message */}
            {successMessage ? (
              <View style={styles.successBox}>
                <Text style={styles.successText}>✓ {successMessage}</Text>
              </View>
            ) : null}

            {/* Name Field */}
            <Text style={styles.label}>Full Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Your Name"
              placeholderTextColor="#8696A0"
              autoCapitalize="words"
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (errorMessage) setErrorMessage('');
              }}
              onEndEditing={() => {
                if (name.trim()) {
                  logUserActivity('INTERACTION', 'User finished entering Name in Register', {
                    name: name.trim(),
                  });
                }
              }}
            />

            {/* Email Field */}
            <Text style={styles.label}>Email address</Text>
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
              onEndEditing={() => {
                if (email.trim()) {
                  logUserActivity('INTERACTION', 'User finished entering Email in Register', {
                    email: email.trim(),
                  });
                }
              }}
            />

            {/* Password Field */}
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="At least 6 characters"
              placeholderTextColor="#8696A0"
              secureTextEntry
              autoCapitalize="none"
              value={password}
              onChangeText={(text) => {
                setPassword(text);
                if (errorMessage) setErrorMessage('');
              }}
              onEndEditing={() => {
                if (password) {
                  logUserActivity('INTERACTION', 'User finished entering Password in Register', {
                    length: password.length,
                  });
                }
              }}
            />

            {/* Confirm Password Field */}
            <Text style={styles.label}>Confirm Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Repeat your password"
              placeholderTextColor="#8696A0"
              secureTextEntry
              autoCapitalize="none"
              value={confirmPassword}
              onChangeText={(text) => {
                setConfirmPassword(text);
                if (errorMessage) setErrorMessage('');
              }}
              onEndEditing={() => {
                if (confirmPassword) {
                  logUserActivity('INTERACTION', 'User finished entering Confirm Password in Register', {
                    length: confirmPassword.length,
                    matchesPassword: confirmPassword === password,
                  });
                }
              }}
            />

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
                <ActivityIndicator color="#FFFFFF" size="small" />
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
        </ScrollView>
      </KeyboardAvoidingView>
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
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  header: {
    alignItems: 'center',
    marginBottom: 28,
  },
  title: {
    fontSize: 26,
    fontWeight: '700',
    color: '#008069',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    color: '#667781',
    textAlign: 'center',
  },
  form: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111B21',
    marginBottom: 6,
    marginTop: 12,
  },
  input: {
    backgroundColor: '#F0F2F5',
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: '#111B21',
    borderWidth: 1,
    borderColor: '#E9EDEF',
  },
  button: {
    backgroundColor: '#008069',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 24,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    backgroundColor: '#80BFA8',
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  errorBox: {
    backgroundColor: '#FFEBEE',
    padding: 10,
    borderRadius: 6,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#D32F2F',
  },
  errorText: {
    color: '#D32F2F',
    fontSize: 14,
    fontWeight: '500',
  },
  successBox: {
    backgroundColor: '#E8F5E9',
    padding: 10,
    borderRadius: 6,
    marginBottom: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#2E7D32',
  },
  successText: {
    color: '#2E7D32',
    fontSize: 14,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 20,
  },
  footerText: {
    fontSize: 14,
    color: '#667781',
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '600',
    color: '#008069',
  },
});
