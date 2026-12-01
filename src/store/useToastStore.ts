import { create } from 'zustand';

export type ToastVariant = 'success' | 'info' | 'error';

export interface ToastPayload {
  title: string;
  subtitle?: string;
  variant?: ToastVariant;
  durationMs?: number;
}

interface ToastState {
  visible: boolean;
  title: string;
  subtitle?: string;
  variant: ToastVariant;
  toastKey: number;
  showToast: (payload: ToastPayload) => void;
  hideToast: () => void;
}

let dismissTimer: ReturnType<typeof setTimeout> | null = null;

export const useToastStore = create<ToastState>((set) => ({
  visible: false,
  title: '',
  subtitle: undefined,
  variant: 'info',
  toastKey: 0,
  showToast: ({
    title,
    subtitle,
    variant = 'info',
    durationMs = 2800,
  }) => {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
    }
    set((state) => ({
      visible: true,
      title,
      subtitle,
      variant,
      toastKey: state.toastKey + 1,
    }));
    dismissTimer = setTimeout(() => {
      set({ visible: false });
      dismissTimer = null;
    }, durationMs);
  },
  hideToast: () => {
    if (dismissTimer) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
    set({ visible: false });
  },
}));
