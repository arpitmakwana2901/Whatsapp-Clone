
import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChatMessage,
  connectSocket,
  sendMessage,
  onReceiveMessage,
} from '@/services/socketService';
import { logUserActivity } from '@/utils/activityLogger';

export default function ChatScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    userId?: string;
    userName?: string;
    userEmail?: string;
  }>();

  const [messageText, setMessageText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const contactName = params.userName || 'Chat';
  const contactEmail = params.userEmail || '';
  const contactId = params.userId || '';
  const initialLetter = contactName.charAt(0).toUpperCase();

  useEffect(() => {
    logUserActivity('NAV', `Opened Chat screen with "${contactName}"`, {
      contactId,
      contactName,
      contactEmail,
    });

    connectSocket();

    const unsubscribe = onReceiveMessage((message) => {
      logUserActivity('CHAT', `Received incoming message`, {
        from: message.senderId,
        text: message.text,
        createdAt: message.createdAt,
      });
      setMessages((previousMessages) => [
        ...previousMessages,
        message,
      ]);
    });

    return () => {
      logUserActivity('NAV', `Closed Chat screen with "${contactName}"`);
      unsubscribe();
    };
  }, [contactId, contactName, contactEmail]);

  const handleBack = () => {
    logUserActivity('INTERACTION', `User clicked back from chat with "${contactName}"`);
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        logUserActivity('INTERACTION', 'User pressed Android Hardware Back button in Chat');
        handleBack();
        return true;
      },
    );

    return () => subscription.remove();
  }, [contactName]);

  const handleSendMessage = () => {
    const trimmedMessage = messageText.trim();

    if (!trimmedMessage) {
      logUserActivity('INTERACTION', 'Send button ignored: message is empty');
      return;
    }

    logUserActivity('CHAT', `User sent message to "${contactName}"`, {
      to: contactName,
      contactId,
      text: trimmedMessage,
    });

    const newMessage: ChatMessage = {
      text: trimmedMessage,
      senderId: 'current-user',
      createdAt: new Date().toISOString(),
    };

    sendMessage(newMessage);
    setMessageText('');
  };

  return (
    <SafeAreaView
      style={styles.safeArea}
      edges={['top', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Pressable
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
            onPress={handleBack}
          >
            <Text style={styles.backArrow}>←</Text>
          </Pressable>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initialLetter}</Text>
          </View>

          <View style={styles.headerInfo}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {contactName}
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {contactEmail || 'Socket.IO chat'}
            </Text>
          </View>
        </View>

        <ScrollView
          style={styles.chatArea}
          contentContainerStyle={styles.chatContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.encryptionCard}>
            <Text style={styles.encryptionText}>
              Messages in this demo are sent through your Socket.IO server.
              End-to-end encryption is not implemented.
            </Text>
          </View>

          {messages.length === 0 && (
            <View style={styles.placeholderCard}>
              <Text style={styles.placeholderTitle}>
                Say hello to {contactName} 👋
              </Text>
              <Text style={styles.placeholderSubtitle}>
                Send a message to test real-time communication.
              </Text>
            </View>
          )}

          {messages.map((message, index) => {
            const isMine = message.senderId === 'current-user';

            return (
              <View
                key={`${message.createdAt}-${index}`}
                style={[
                  styles.messageBubble,
                  isMine ? styles.myMessage : styles.otherMessage,
                ]}
              >
                <Text style={styles.messageText}>{message.text}</Text>
                <Text style={styles.messageTime}>
                  {new Date(message.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            );
          })}
        </ScrollView>

        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            placeholder="Type a message..."
            placeholderTextColor="#8696A0"
            value={messageText}
            onChangeText={setMessageText}
            onEndEditing={() => {
              if (messageText.trim()) {
                logUserActivity('INTERACTION', 'User finished typing message draft in Chat', {
                  length: messageText.length,
                });
              }
            }}
            multiline
            maxLength={2000}
            onSubmitEditing={handleSendMessage}
          />

          <Pressable
            style={({ pressed }) => [
              styles.sendButton,
              pressed && styles.pressed,
              !messageText.trim() && styles.sendButtonDisabled,
            ]}
            onPress={handleSendMessage}
          >
            <Text style={styles.sendIcon}>➤</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#008069',
  },
  container: {
    flex: 1,
    backgroundColor: '#EFEAE2',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#008069',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  backButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  backArrow: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#128C7E',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  headerInfo: {
    flex: 1,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
  },
  headerSubtitle: {
    color: '#E8F5E9',
    fontSize: 12,
  },
  pressed: {
    opacity: 0.7,
  },
  chatArea: {
    flex: 1,
    paddingHorizontal: 12,
  },
  chatContent: {
    flexGrow: 1,
    paddingVertical: 16,
    justifyContent: 'flex-end',
  },
  encryptionCard: {
    backgroundColor: '#FFEECD',
    borderRadius: 8,
    padding: 10,
    maxWidth: '90%',
    alignSelf: 'center',
    marginBottom: 20,
  },
  encryptionText: {
    fontSize: 12,
    color: '#54656F',
    textAlign: 'center',
    lineHeight: 16,
  },
  placeholderCard: {
    backgroundColor: '#FFFFFF',
    padding: 20,
    borderRadius: 12,
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '90%',
  },
  placeholderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111B21',
    marginBottom: 8,
    textAlign: 'center',
  },
  placeholderSubtitle: {
    fontSize: 13,
    color: '#667781',
    textAlign: 'center',
    lineHeight: 18,
  },
  messageBubble: {
    maxWidth: '82%',
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: 10,
    marginBottom: 8,
  },
  myMessage: {
    backgroundColor: '#D9FDD3',
    alignSelf: 'flex-end',
    borderTopRightRadius: 3,
  },
  otherMessage: {
    backgroundColor: '#FFFFFF',
    alignSelf: 'flex-start',
    borderTopLeftRadius: 3,
  },
  messageText: {
    color: '#111B21',
    fontSize: 15,
  },
  messageTime: {
    color: '#667781',
    fontSize: 10,
    textAlign: 'right',
    marginTop: 4,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: '#F0F2F5',
  },
  textInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: '#111B21',
    maxHeight: 100,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#008069',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#80BFA8',
  },
  sendIcon: {
    color: '#FFFFFF',
    fontSize: 18,
    marginLeft: 2,
  },
});
