import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, Check, Send } from 'lucide-react-native';
import { fetchAllUsers, UserItem } from '@/services/userService';
import { ChatMessage } from '@/services/socketService';
import { getMessagePreviewLabel } from '@/services/messageService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { Avatar } from '@/components/ui/Avatar';
import { IconButton } from '@/components/ui/IconButton';
import { SearchBar } from '@/components/ui/SearchBar';

interface ForwardMessageModalProps {
  visible: boolean;
  message: ChatMessage | null;
  currentUserId: string;
  token?: string | null;
  onClose: () => void;
  onConfirmForward: (targetContacts: UserItem[], message: ChatMessage) => void;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  visible,
  message,
  currentUserId,
  token,
  onClose,
  onConfirmForward,
}) => {
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const [contacts, setContacts] = useState<UserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    fetchAllUsers(token)
      .then((res) => {
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setContacts(res.data.filter((u) => u._id !== currentUserId));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [visible, token, currentUserId]);

  const handleClose = () => {
    setSelectedIds([]);
    setSearchQuery('');
    setLoading(true);
    onClose();
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (u) =>
        u.name?.toLowerCase().includes(q) ||
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.userId?.toLowerCase().includes(q),
    );
  }, [contacts, searchQuery]);

  const toggleContact = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSendForward = () => {
    if (!message || selectedIds.length === 0) return;
    const targets = contacts.filter((c) => selectedIds.includes(c._id));
    onConfirmForward(targets, message);
    handleClose();
  };

  if (!message) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={handleClose}>
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <AuroraBackground subtle />

        <View
          style={[
            styles.header,
            {
              paddingHorizontal: spacing.lg,
              paddingVertical: spacing.md,
              gap: spacing.md,
            },
          ]}
        >
          <IconButton
            icon={<ArrowLeft size={20} color={colors.text.primary} />}
            onPress={handleClose}
            accessibilityLabel="Close forward modal"
          />
          <View style={styles.headerTextGroup}>
            <Text style={[typography.h2, { color: colors.text.primary }]}>
              Forward to
            </Text>
            <Text
              style={[typography.caption, { color: colors.text.secondary }]}
              numberOfLines={1}
            >
              {getMessagePreviewLabel(message)}
            </Text>
          </View>
        </View>

        <View style={{ paddingHorizontal: spacing.lg, marginBottom: spacing.md }}>
          <SearchBar
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search contacts..."
          />
        </View>

        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator size="large" color={colors.accent.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredContacts}
            keyExtractor={(item) => item._id}
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: spacing.xxl,
              gap: spacing.sm,
            }}
            ListEmptyComponent={() => (
              <View style={styles.centered}>
                <Text style={[typography.body, { color: colors.text.muted }]}>
                  No contacts found
                </Text>
              </View>
            )}
            renderItem={({ item }) => {
              const isSelected = selectedIds.includes(item._id);
              return (
                <Pressable
                  style={({ pressed }) => [
                    styles.contactRow,
                    {
                      backgroundColor: isSelected
                        ? colors.accent.primarySoft
                        : colors.bg.secondary,
                      borderColor: isSelected
                        ? colors.accent.primary
                        : colors.border.subtle,
                      borderRadius: radius.lg,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.md,
                      gap: spacing.md,
                    },
                    pressed && styles.pressed,
                  ]}
                  onPress={() => toggleContact(item._id)}
                >
                  <Avatar
                    name={item.name}
                    avatarUrl={item.avatarUrl}
                    size={48}
                    isOnline={Boolean(item.isOnline)}
                  />

                  <View style={styles.contactInfo}>
                    <Text
                      style={[
                        typography.bodySemiBold,
                        { color: colors.text.primary },
                      ]}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        { color: colors.text.muted, marginTop: 2 },
                      ]}
                      numberOfLines={1}
                    >
                      {item.userId ? `@${item.userId} • ` : ''}
                      {item.email}
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.selectCircle,
                      {
                        borderRadius: radius.full,
                        borderColor: isSelected
                          ? colors.accent.primary
                          : colors.border.medium,
                        backgroundColor: isSelected
                          ? colors.accent.primary
                          : 'transparent',
                      },
                    ]}
                  >
                    {isSelected ? (
                      <Check size={14} color={colors.text.onAccent} />
                    ) : null}
                  </View>
                </Pressable>
              );
            }}
          />
        )}

        {selectedIds.length > 0 ? (
          <View
            style={[
              styles.footerBar,
              {
                backgroundColor: colors.bg.glassStrong,
                borderTopColor: colors.border.subtle,
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
              },
            ]}
          >
            <Text
              style={[typography.bodySemiBold, { color: colors.text.primary }]}
              numberOfLines={1}
            >
              {selectedIds.length}{' '}
              {selectedIds.length === 1 ? 'chat' : 'chats'} selected
            </Text>
            <Pressable
              onPress={handleSendForward}
              style={({ pressed }) => [
                shadows.glow,
                { borderRadius: radius.full },
                pressed && styles.pressed,
              ]}
            >
              <LinearGradient
                colors={colors.accent.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.forwardFab, { borderRadius: radius.full }]}
              >
                <Send size={19} color={colors.text.onAccent} />
              </LinearGradient>
            </Pressable>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
};

export default ForwardMessageModal;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTextGroup: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 48,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
  contactInfo: {
    flex: 1,
  },
  selectCircle: {
    width: 24,
    height: 24,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  forwardFab: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});
