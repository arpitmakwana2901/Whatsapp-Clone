// src/components/status/StatusComposerModal.tsx
// Modal composer for creating text (gradient) or photo (camera/gallery) status updates.

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Camera, Images, Palette, Send, Type, X } from 'lucide-react-native';

import { IconButton } from '@/components/ui/IconButton';
import {
  createImageStatus,
  createTextStatus,
  StatusItem,
} from '@/services/statusService';
import { useToastStore } from '@/store/useToastStore';
import { useAuroraTheme } from '@/theme';

const STATUS_GRADIENTS: readonly (readonly [string, string])[] = [
  ['#6C5CE7', '#00D4AA'],
  ['#EC4899', '#8B5CF6'],
  ['#3B82F6', '#06B6D4'],
  ['#F59E0B', '#EF4444'],
  ['#10B981', '#059669'],
];

interface PickedImageAsset {
  uri: string;
  name: string;
  mimeType: string;
  webFile?: any;
}

interface StatusComposerModalProps {
  visible: boolean;
  token: string | null;
  onClose: () => void;
  onStatusPosted: (status: StatusItem) => void;
}

export const StatusComposerModal: React.FC<StatusComposerModalProps> = ({
  visible,
  token,
  onClose,
  onStatusPosted,
}) => {
  const { colors, radius, spacing, typography } = useAuroraTheme();
  const showToast = useToastStore((s) => s.showToast);

  const [mode, setMode] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('');
  const [gradientIdx, setGradientIdx] = useState(0);
  const [pickedImage, setPickedImage] = useState<PickedImageAsset | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const activeGradient = STATUS_GRADIENTS[gradientIdx];

  const resetAndClose = () => {
    if (isSubmitting) return;
    setMode('text');
    setText('');
    setPickedImage(null);
    setGradientIdx(0);
    onClose();
  };

  const applyPickerAsset = (asset: ImagePicker.ImagePickerAsset, fallbackPrefix: string) => {
    setPickedImage({
      uri: asset.uri,
      name: asset.fileName || `${fallbackPrefix}-${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
      webFile: (asset as any).file,
    });
    setMode('image');
  };

  const handlePickFromGallery = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photos Permission',
          'Please allow photo library access to share a photo status.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        applyPickerAsset(result.assets[0], 'status');
      }
    } catch (error: any) {
      showToast({
        title: 'Gallery Error',
        subtitle: error?.message || 'Unable to open photo library.',
        variant: 'error',
      });
    }
  };

  const handleTakePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Camera Permission',
          'Please allow camera access to capture a photo status.',
        );
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });

      if (!result.canceled && result.assets?.[0]) {
        applyPickerAsset(result.assets[0], 'camera-status');
      }
    } catch (error: any) {
      showToast({
        title: 'Camera Error',
        subtitle: error?.message || 'Unable to open camera.',
        variant: 'error',
      });
    }
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (mode === 'text' && !text.trim()) {
      showToast({
        title: 'Empty Status',
        subtitle: 'Type a note or pick a photo to post.',
        variant: 'info',
      });
      return;
    }

    if (mode === 'image' && !pickedImage) {
      showToast({
        title: 'No Photo Selected',
        subtitle: 'Choose a photo from gallery or camera first.',
        variant: 'info',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const res =
        mode === 'image' && pickedImage
          ? await createImageStatus(
              {
                uri: pickedImage.uri,
                name: pickedImage.name,
                mimeType: pickedImage.mimeType,
                caption: text.trim(),
                backgroundColors: activeGradient,
                webFile: pickedImage.webFile,
              },
              token,
            )
          : await createTextStatus(
              {
                text: text.trim(),
                backgroundColors: activeGradient,
              },
              token,
            );

      if (!res.success || !res.data) {
        showToast({
          title: 'Status Failed',
          subtitle: res.message || 'Could not post status update.',
          variant: 'error',
        });
        return;
      }

      showToast({
        title: 'Status Posted',
        subtitle: 'Visible to friends for 24 hours.',
        variant: 'success',
      });
      setMode('text');
      setText('');
      setPickedImage(null);
      setGradientIdx(0);
      onStatusPosted(res.data);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={resetAndClose}
    >
      <LinearGradient
        colors={mode === 'text' ? activeGradient : ['#0A0F1C', '#111827']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.root}
      >
        <SafeAreaView style={styles.safeArea}>
          <KeyboardAvoidingView
            style={styles.safeArea}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            {/* Header Toolbar */}
            <View
              style={[
                styles.topBar,
                { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
              ]}
            >
              <IconButton
                icon={<X size={20} color="#FFFFFF" />}
                onPress={resetAndClose}
                accessibilityLabel="Close status composer"
              />

              <View style={[styles.topActions, { gap: spacing.xs }]}>
                <IconButton
                  icon={<Type size={18} color="#FFFFFF" />}
                  onPress={() => {
                    setMode('text');
                    setPickedImage(null);
                  }}
                  accessibilityLabel="Text status mode"
                />
                {mode === 'text' ? (
                  <IconButton
                    icon={<Palette size={18} color="#FFFFFF" />}
                    onPress={() =>
                      setGradientIdx((prev) => (prev + 1) % STATUS_GRADIENTS.length)
                    }
                    accessibilityLabel="Change background color"
                  />
                ) : null}
                <IconButton
                  icon={<Images size={18} color="#FFFFFF" />}
                  onPress={handlePickFromGallery}
                  accessibilityLabel="Pick photo from gallery"
                />
                {Platform.OS !== 'web' ? (
                  <IconButton
                    icon={<Camera size={18} color="#FFFFFF" />}
                    onPress={handleTakePhoto}
                    accessibilityLabel="Capture photo with camera"
                  />
                ) : null}
              </View>
            </View>

            {/* Main Composer Area */}
            <View style={[styles.stage, { paddingHorizontal: spacing.xl }]}>
              {mode === 'image' && pickedImage ? (
                <View style={styles.imagePreviewWrap}>
                  <Image
                    source={{ uri: pickedImage.uri }}
                    style={[styles.previewImage, { borderRadius: radius.xl }]}
                    contentFit="contain"
                  />
                </View>
              ) : (
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder="Type a status..."
                  placeholderTextColor="rgba(255,255,255,0.68)"
                  multiline
                  maxLength={700}
                  autoFocus={visible && mode === 'text'}
                  style={[
                    typography.display,
                    styles.textComposerInput,
                    { color: '#FFFFFF' },
                  ]}
                />
              )}
            </View>

            {/* Bottom Caption (Photo mode) + Send Button */}
            <View
              style={[
                styles.bottomBar,
                {
                  paddingHorizontal: spacing.lg,
                  paddingBottom: spacing.lg,
                  gap: spacing.sm,
                },
              ]}
            >
              {mode === 'image' ? (
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder="Add a caption..."
                  placeholderTextColor="rgba(255,255,255,0.65)"
                  maxLength={300}
                  style={[
                    typography.body,
                    styles.captionInput,
                    {
                      color: '#FFFFFF',
                      borderRadius: radius.full,
                      paddingHorizontal: spacing.lg,
                      paddingVertical: spacing.sm + 2,
                    },
                  ]}
                />
              ) : (
                <View style={styles.paletteDots}>
                  {STATUS_GRADIENTS.map((pair, idx) => (
                    <Pressable
                      key={`${pair[0]}-${pair[1]}`}
                      onPress={() => setGradientIdx(idx)}
                      style={[
                        styles.dotOuter,
                        idx === gradientIdx && styles.dotOuterActive,
                      ]}
                    >
                      <LinearGradient
                        colors={pair}
                        style={styles.dotInner}
                      />
                    </Pressable>
                  ))}
                </View>
              )}

              <Pressable
                onPress={handleSubmit}
                disabled={isSubmitting}
                style={({ pressed }) => [
                  styles.sendBtn,
                  {
                    backgroundColor: colors.accent.primary,
                    borderRadius: radius.full,
                    opacity: pressed || isSubmitting ? 0.8 : 1,
                  },
                ]}
                accessibilityLabel="Post status"
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Send size={20} color="#FFFFFF" />
                )}
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textComposerInput: {
    width: '100%',
    textAlign: 'center',
    maxHeight: 320,
  },
  imagePreviewWrap: {
    width: '100%',
    height: '85%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  captionInput: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  paletteDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dotOuter: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dotOuterActive: {
    borderColor: '#FFFFFF',
  },
  dotInner: {
    width: 22,
    height: 22,
    borderRadius: 999,
  },
  sendBtn: {
    width: 50,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
