// src/app/(auth)/_layout.tsx
// Stack navigator for authentication screens (Login and Register)

import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
      }}
    />
  );
}
