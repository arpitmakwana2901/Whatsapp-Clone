// src/app/(auth)/_layout.tsx
// Stack navigator for authentication screens (Mobile Register and OTP Verification)

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="register" />
      <Stack.Screen name="verify-otp" />
      <Stack.Screen name="login" />
      <Stack.Screen name="verify-email" />
    </Stack>
  );
}
