'use client';

import { useEffect } from 'react';
import { runWhenIdle } from '@/lib/idle';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __toDeferredPwaPrompt?: BeforeInstallPromptEvent | null;
  }
}

export default function PwaRegistrar() {
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      window.__toDeferredPwaPrompt = e as BeforeInstallPromptEvent;
      window.dispatchEvent(new Event('pwa-install-available'));
    };

    const onInstalled = () => {
      window.__toDeferredPwaPrompt = null;
      window.dispatchEvent(new Event('pwa-install-available'));
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    const cancelIdle = runWhenIdle(() => {
      if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
        navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
      }
    }, 2500);

    return () => {
      cancelIdle();
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  return null;
}
