// src/app/(auth)/login.tsx
// Login screen for WhatsApp Clone with comprehensive activity & error logging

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

import { useAuth } from '@/context/AuthContext';
import { loginUser } from '@/services/authService';
import { logAuthError, logAuthSuccess, logUserActivity } from '@/utils/activityLogger';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();

  // Local state for input fields and UI status
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Log screen view on mount
  useEffect(() => {
    logUserActivity('NAV', 'User opened Login screen');
  }, []);

  // Handle Login button press
  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    const hasPassword = Boolean(password.trim());

    logUserActivity('AUTH', 'User pressed "Log In" button', {
      emailEntered: trimmedEmail || '[EMPTY]',
      passwordLength: password.length,
    });

    // 1. Validation: check if fields are empty
    if (!trimmedEmail || !hasPassword) {
      const validationErr = 'Please enter both email and password.';
      logAuthError('LOGIN', validationErr, {
        emailProvided: Boolean(trimmedEmail),
        passwordProvided: hasPassword,
      });
      setErrorMessage(validationErr);
      return;
    }

    setErrorMessage('');
    setSuccessMessage('');
    setIsLoading(true);

    try {
      // 2. Call backend login API
      logUserActivity('AUTH', `Submitting login credentials to server for ${trimmedEmail}`);
      const result = await loginUser(trimmedEmail, password);

      if (result.success && result.token) {
        setSuccessMessage('Login successful!');
        logAuthSuccess('LOGIN', `User successfully authenticated: ${trimmedEmail}`, {
          user: result.user,
          hasToken: true,
        });

        // 3. Save token and user in AuthContext and SecureStore
        await login(result.token, result.user || { name: 'User', email: trimmedEmail });

        logUserActivity('NAV', 'Redirecting user to Chats screen (Home)');
        router.replace('/' as any);
      } else {
        const failureReason = result.message || 'Login failed. Please check credentials.';
        logAuthError('LOGIN', failureReason, {
          email: trimmedEmail,
          serverResult: result,
        });
        setErrorMessage(failureReason);
      }
    } catch (error: any) {
      const clientError = error?.message || 'An unexpected error occurred during login.';
      logAuthError('LOGIN', `Client Exception: ${clientError}`, {
        email: trimmedEmail,
        stack: error?.stack,
      });
      setErrorMessage(clientError);
    } finally {
      setIsLoading(false);
    }
  };

  const handleNavigateToRegister = () => {
    logUserActivity('INTERACTION', 'User clicked "Register here" link');
    router.push('/register' as any);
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
            <Text style={styles.title}>Welcome back</Text>
            <Text style={styles.subtitle}>
              Sign in to continue using WhatsApp Clone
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
                  logUserActivity('INTERACTION', 'User finished editing Email in Login', {
                    email: email.trim(),
                  });
                }
              }}
            />

            {/* Password Field */}
            <Text style={styles.label}>Password</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your password"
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
                  logUserActivity('INTERACTION', 'User finished entering Password in Login', {
                    length: password.length,
                  });
                }
              }}
            />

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
                <ActivityIndicator color="#FFFFFF" size="small" />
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
    marginBottom: 32,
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
