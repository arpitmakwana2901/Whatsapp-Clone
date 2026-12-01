# TAVRA — Aurora UI

**TAVRA** is a real-time mobile messaging application built with **Expo**, **React Native**, **TypeScript**, **Expo Router**, **Zustand**, **Reanimated**, **FlashList**, and **Socket.IO**.

The UI uses the **Aurora** design language: dark-first deep space navy surfaces, frosted glass layers, electric violet (`#6C5CE7`) & aqua mint (`#00D9C0`) gradients, rounded-square avatars, and tactile Reanimated micro-interactions—while keeping all existing authentication, REST API, Socket.IO, media upload, and voice recording functionality intact.

## How to Run

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Start the Expo dev server**

   ```bash
   npx expo start
   ```

3. **Run typecheck & lint**

   ```bash
   npx tsc --noEmit
   npx expo lint
   ```

## Folder Structure

```text
src/
├── app/                   # Expo Router screens (tabs, chat detail, auth flow)
│   ├── _layout.tsx        # Root layout, Inter font loading, Aurora theme & auth guard
│   ├── index.tsx          # Chats home screen (FlashList, filters, swipe actions, New Chat modal)
│   ├── chat.tsx           # Conversation screen (bubbles, typing dots, voice notes, media)
│   ├── calls.tsx          # Calls tab
│   ├── explore.tsx        # Status / Updates tab
│   ├── communities.tsx    # Communities screen
│   ├── settings.tsx       # Settings tab (profile card, Dark/Light toggle, grouped rows, logout)
│   └── (auth)/            # Login, Register, and Email OTP verification screens
├── components/
│   ├── app-tabs.tsx       # Floating pill-shaped glass tab bar using expo-router/ui
│   ├── chat/              # MessageBubble, SwipeableMessage, MessageActionModal, VoiceNotePlayer, etc.
│   └── ui/                # Reusable Aurora atoms & molecules (Avatar, Badge, GlassCard, etc.)
├── context/               # Existing AuthContext preserving session & socket lifecycle
├── data/                  # Mock data (mockChats.ts, mockMessages.ts)
├── hooks/                 # Custom hooks (useAuroraPress)
├── services/              # Existing API, Socket.IO, and storage services
├── store/                 # Zustand stores with AsyncStorage persistence (Theme, Chat UI, User prefs)
├── theme/                 # Aurora colors (Dark & Light), Inter typography, spacing, radius, shadows
├── types/                 # Strict TypeScript interfaces
└── utils/                 # Formatting helpers & activity logger
```

## Key Design Decisions

- **Dark-first Aurora Palette + Light Mode Toggle**: `#0A0E1A` deep space navy primary canvas paired with `#121826` / `#1A2236` glass surfaces, `#6C5CE7` electric violet accents, and `#00D9C0` aqua-mint sent message gradients, persisted via `useThemeStore` + `AsyncStorage`.
- **Distinctive Rounded-Square Avatars**: 56px rounded-square tiles (`borderRadius: size * 0.3`) with gradient unread rings and online status indicators.
- **Floating Glass Pill Tab Bar**: Built with `expo-router/ui` (`Tabs`, `TabList`, `TabTrigger`) and Reanimated spring indicator sliding behind the active tab.
- **Preserved Backend & Real-Time Logic**: Existing `AuthContext`, `socketService`, `messageService`, `userService`, voice recording (`expo-audio`), media picking (`expo-image-picker`, `expo-document-picker`), and OTP auth flows remain untouched in behavior.
