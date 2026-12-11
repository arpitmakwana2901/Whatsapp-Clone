// src/hooks/useEmailOtpAutofill.ts
// Auto-fills 6-digit email OTP from OS autofill/paste and clipboard when returning from an email app.

import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';

/**
 * Extracts a 6-digit OTP code from arbitrary text (e.g. copied email body or raw digits).
 */
export const extractOtpFromText = (rawText: string): string => {
  if (!rawText) return '';
  const wordBoundaryMatch = rawText.match(/\b(\d{6})\b/);
  if (wordBoundaryMatch?.[1]) {
    return wordBoundaryMatch[1];
  }
  return rawText.replace(/[^0-9]/g, '').slice(0, 6);
};

interface UseEmailOtpAutofillOptions {
  enabled: boolean;
  currentOtp: string;
  onOtpDetected: (code: string, source: 'clipboard' | 'paste') => void;
}

export const useEmailOtpAutofill = ({
  enabled,
  currentOtp,
  onOtpDetected,
}: UseEmailOtpAutofillOptions) => {
  const initialClipboardRef = useRef<string | null>(null);
  const lastConsumedClipboardRef = useRef<string | null>(null);
  const appStateRef = useRef<string>(AppState.currentState || 'active');

  const checkClipboardForOtp = useCallback(
    async (force = false): Promise<boolean> => {
      if (!enabled) return false;
      try {
        const hasString = await Clipboard.hasStringAsync();
        if (!hasString) return false;

        const clipText = (await Clipboard.getStringAsync())?.trim();
        if (!clipText) return false;

        if (!force) {
          if (
            clipText === initialClipboardRef.current ||
            clipText === lastConsumedClipboardRef.current
          ) {
            return false;
          }
        }

        const extracted = extractOtpFromText(clipText);
        if (extracted.length !== 6) return false;

        lastConsumedClipboardRef.current = clipText;
        onOtpDetected(extracted, force ? 'paste' : 'clipboard');
        return true;
      } catch {
        return false;
      }
    },
    [enabled, onOtpDetected],
  );

  // Snapshot existing clipboard when OTP step becomes active so stale codes are ignored
  useEffect(() => {
    if (!enabled) {
      initialClipboardRef.current = null;
      lastConsumedClipboardRef.current = null;
      return;
    }

    if (Platform.OS === 'web') return;

    Clipboard.hasStringAsync()
      .then((hasStr) => (hasStr ? Clipboard.getStringAsync() : ''))
      .then((text) => {
        initialClipboardRef.current = text?.trim() || null;
      })
      .catch(() => {});
  }, [enabled]);

  // Auto-check clipboard when returning from Gmail / Email app on mobile
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;

    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (
        (prevState === 'background' || prevState === 'inactive') &&
        nextState === 'active' &&
        currentOtp.length < 6
      ) {
        checkClipboardForOtp(false);
      }
    });

    return () => {
      subscription.remove();
    };
  }, [enabled, currentOtp.length, checkClipboardForOtp]);

  return {
    pasteOtpFromClipboard: () => checkClipboardForOtp(true),
  };
};
