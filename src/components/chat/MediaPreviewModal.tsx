import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { FileText, Film, Send, X } from 'lucide-react-native';
import { formatFileSize } from '@/services/messageService';
import { useAuroraTheme } from '@/theme';
import { AuroraBackground } from '@/components/ui/AuroraBackground';
import { IconButton } from '@/components/ui/IconButton';

export interface PendingMediaAttachment {
  kind: 'image' | 'file';
  uri: string;
  name: string;
  mimeType: string;
  size?: number;
  webFile?: unknown;
}

interface MediaPreviewModalProps {
  attachment: PendingMediaAttachment | null;
  recipientName: string;
  onCancel: () => void;
  onSend: (attachment: PendingMediaAttachment, caption: string) => void;
}

export const MediaPreviewModal: React.FC<MediaPreviewModalProps> = ({
  attachment,
  recipientName,
  onCancel,
  onSend,
}) => {
  const { colors, radius, shadows, spacing, typography } = useAuroraTheme();
  const [caption, setCaption] = useState('');

  if (!attachment) return null;

  const isVideo = Boolean(
    attachment.mimeType?.toLowerCase().startsWith('video/') ||
      /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(attachment.name || ''),
  );

  const handleSend = () => {
    const trimmed = caption.trim();
    setCaption('');
    onSend(attachment, trimmed);
  };

  const handleCancel = () => {
    setCaption('');
    onCancel();
  };

  return (
    <Modal
      visible={Boolean(attachment)}
      animationType="slide"
      onRequestClose={handleCancel}
    >
      <SafeAreaView
        style={[styles.safeArea, { backgroundColor: colors.bg.primary }]}
        edges={['top', 'bottom', 'left', 'right']}
      >
        <AuroraBackground />
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View
            style={[
              styles.topBar,
              { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, gap: spacing.md },
            ]}
          >
            <IconButton
              icon={<X size={20} color={colors.icon.primary} />}
              onPress={handleCancel}
              accessibilityLabel="Close preview"
            />
            <Text
              style={[typography.bodySemiBold, { color: colors.text.primary, flex: 1 }]}
              numberOfLines={1}
            >
              Send to {recipientName}
            </Text>
          </View>

          <View style={[styles.previewArea, { paddingHorizontal: spacing.lg }]}>
            {attachment.kind === 'image' ? (
              <Image
                source={{ uri: attachment.uri }}
                style={[styles.previewImage, { borderRadius: radius.lg }]}
                contentFit="contain"
              />
            ) : (
              <View
                style={[
                  styles.fileCard,
                  shadows.card,
                  {
                    backgroundColor: colors.bg.tertiary,
                    borderColor: colors.border.medium,
                    borderRadius: radius.xl,
                    padding: spacing.xxl,
                  },
                ]}
              >
                <View
                  style={[
                    styles.fileIconCircle,
                    {
                      borderRadius: radius.xl,
                      marginBottom: spacing.lg,
                      backgroundColor: colors.accent.primary,
                    },
                  ]}
                >
                  {isVideo ? (
                    <Film size={38} color={colors.text.onAccent} />
                  ) : (
                    <FileText size={38} color={colors.text.onAccent} />
                  )}
                </View>
                <Text
                  style={[
                    typography.bodySemiBold,
                    { color: colors.text.primary, textAlign: 'center', marginBottom: spacing.xs },
                  ]}
                  numberOfLines={2}
                >
                  {attachment.name}
                </Text>
                <Text
                  style={[
                    typography.caption,
                    { color: colors.text.secondary, textAlign: 'center' },
                  ]}
                >
                  {attachment.mimeType || 'Document'}
                  {attachment.size ? ` • ${formatFileSize(attachment.size)}` : ''}
                </Text>
              </View>
            )}
          </View>

          <View
            style={[
              styles.bottomBar,
              {
                paddingHorizontal: spacing.lg,
                paddingVertical: spacing.md,
                gap: spacing.sm + 2,
              },
            ]}
          >
            <TextInput
              style={[
                typography.body,
                styles.captionInput,
                {
                  backgroundColor: colors.bg.tertiary,
                  borderColor: colors.border.subtle,
                  color: colors.text.primary,
                  borderRadius: radius.xl,
                  paddingHorizontal: spacing.lg,
                  paddingVertical: spacing.sm + 2,
                },
              ]}
              placeholder="Add a caption..."
              placeholderTextColor={colors.text.muted}
              value={caption}
              onChangeText={setCaption}
              multiline
              maxLength={1000}
            />
            <Pressable
              onPress={handleSend}
              style={({ pressed }) => [
                shadows.soft,
                { borderRadius: radius.full },
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.sendBtn,
                  {
                    borderRadius: radius.full,
                    backgroundColor: colors.accent.primary,
                  },
                ]}
              >
                <Send size={19} color={colors.text.onAccent} />
              </View>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

export default MediaPreviewModal;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  previewArea: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  fileCard: {
    borderWidth: 1,
    alignItems: 'center',
    width: '88%',
    maxWidth: 340,
  },
  fileIconCircle: {
    width: 80,
    height: 80,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  captionInput: {
    flex: 1,
    borderWidth: 1,
    maxHeight: 100,
  },
  sendBtn: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.8,
  },
});
