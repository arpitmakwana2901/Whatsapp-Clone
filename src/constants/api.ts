// src/constants/api.ts
// Backend API Configuration

import { Platform } from 'react-native';

// NOTE: When running on a physical mobile phone with Expo Go,
// 'localhost' refers to the phone itself, NOT your computer.
// We use your computer's local Wi-Fi IP so physical devices on the same Wi-Fi can connect.
const YOUR_COMPUTER_IP = '192.168.1.19';
const PORT = '3690';

export const API_BASE_URL = Platform.select({
  // Web browser connects directly via localhost
  web: `http://localhost:${PORT}`,
  // Android emulator (10.0.2.2) or physical Android on Wi-Fi
  android: `http://${YOUR_COMPUTER_IP}:${PORT}`,
  // iOS simulator or default physical device
  default: `http://${YOUR_COMPUTER_IP}:${PORT}`,
});
