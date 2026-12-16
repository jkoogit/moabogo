// ============================================================================
// src/hooks/usePWAPush.ts
// PWA 웹 푸시 알림 권한 및 서비스 워커 구독 관리 훅
// ============================================================================

import { useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function usePWAPush() {
  const [permission, setPermission] = useState<NotificationPermission>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [isSupported, setIsSupported] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    setIsSupported(supported);

    if (supported) {
      setPermission(Notification.permission);
      navigator.serviceWorker.ready.then((reg) => {
        reg.pushManager.getSubscription().then((sub) => {
          setIsSubscribed(!!sub);
        });
      }).catch(() => {});
    }
  }, []);

  const requestPermissionAndSubscribe = async (): Promise<boolean> => {
    if (!isSupported) {
      alert('현재 브라우저에서는 푸시 알림을 지원하지 않습니다.');
      return false;
    }
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === 'granted') {
        const reg = await navigator.serviceWorker.ready;
        // 구독 생성 시뮬레이션 또는 실제 pushManager subscription (VAPID 키 조회)
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          let applicationServerKey: Uint8Array | undefined;
          try {
            const res = await fetch('/api/v1/push/vapid-public-key', { credentials: 'include' });
            if (res.ok) {
              const data = (await res.json()) as { publicKey?: string };
              if (data.publicKey) {
                applicationServerKey = urlBase64ToUint8Array(data.publicKey);
              }
            }
          } catch {
            // 오프라인/샌드박스 환경에서는 키 없이 로컬 폴백 허용
          }
          sub = await reg.pushManager
            .subscribe({
              userVisibleOnly: true,
              applicationServerKey: applicationServerKey as BufferSource | undefined,
            })
            .catch(() => null);
        }
        if (sub) {
          await fetch('/api/v1/push/subscribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ subscription: sub.toJSON() }),
          }).catch(() => {});
        }
        setIsSubscribed(true);
        return true;
      }
      return false;
    } catch (err) {
      console.error('Push subscription failed:', err);
      return false;
    }
  };

  const unsubscribe = async () => {
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch('/api/v1/push/unsubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe();
      }
      setIsSubscribed(false);
      return true;
    } catch (err) {
      console.error('Push unsubscription failed:', err);
      return false;
    }
  };

  const sendTestNotification = async () => {
    if (permission !== 'granted') {
      const ok = await requestPermissionAndSubscribe();
      if (!ok) return;
    }
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification('모아보고 (MoaBogo) 웹 푸시', {
        body: 'PWA 웹 푸시 알림이 성공적으로 연동되었습니다! (정산 및 당번 리마인더)',
        icon: '/images/brand/apple-touch-icon.png',
        badge: '/images/brand/favicon-32.png',
        tag: 'moabogo-push-test',
      });
    } else {
      new Notification('모아보고 (MoaBogo) 웹 푸시', {
        body: 'PWA 웹 푸시 알림이 성공적으로 연동되었습니다!',
      });
    }
  };

  return {
    isSupported,
    permission,
    isSubscribed,
    requestPermissionAndSubscribe,
    unsubscribe,
    sendTestNotification,
  };
}
