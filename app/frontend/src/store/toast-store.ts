'use client';

import { create } from 'zustand';

type ToastTone = 'success' | 'danger' | 'info';

type Toast = { id: number; message: string; tone: ToastTone };

type ToastState = {
  toasts: Toast[];
  announcement: Toast | null;
  show: (message: string, tone?: ToastTone) => void;
  dismiss: (id: number) => void;
};

let nextToastId = 0;

export const useToastStore = create<ToastState>()((set) => ({
  toasts: [],
  announcement: null,
  show(message, tone = 'info') {
    const toast: Toast = { id: ++nextToastId, message, tone };
    set(({ toasts }) => ({ toasts: [...toasts, toast], announcement: toast }));
  },
  dismiss(id) {
    set(({ toasts }) => ({
      toasts: toasts.filter((toast) => toast.id !== id),
    }));
  },
}));
