import { supabase } from './supabaseClient';

/**
 * 通知（Web Push、#12）
 * 今は PoC：この端末で通知を許可し、宛先を作って、push-test に自分宛てに1件送ってもらう
 */

// 公開鍵（base64url の文字列）を、pushManager.subscribe が受け取るバイト列に直す
// base64url は、URL で使えるように + を -、/ を _ に変え、末尾の = を省いた形。元の base64 に戻してから読む
const toBytes = (base64url: string) => {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  return Uint8Array.from(binary, c => c.charCodeAt(0));
};

/** 自分宛てにテストの通知を送る。成功なら null、失敗なら画面に出すメッセージを返す */
export const sendTestPush = async (): Promise<string | null> => {
  // 通知の仕組みがない（iPhone の Safari で開いている、古い iOS など）
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return 'この画面では通知を使えません。iPhone は、ホーム画面に追加したアプリから開いてください';
  }

  try {
    // 許可を求める（ボタンを押した流れの中で呼ぶ必要がある。iPhone の決まり）
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') return '通知が許可されていません。iPhone の「設定」→「通知」から許可してください';

    // 宛先を作る（この端末の宛先がもうあれば、それを使う）
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager.getSubscription()
      ?? await registration.pushManager.subscribe({
        // 届いた通知は必ず画面に出す、という約束（ブラウザが求める）
        userVisibleOnly     : true,
        applicationServerKey: toBytes(import.meta.env.VITE_VAPID_PUBLIC_KEY),
      });

    const { error } = await supabase.functions.invoke('push-test', { body: { subscription: subscription.toJSON() } });
    return error ? '通知を送れませんでした' : null;
  } catch (error) {
    console.error('[push]', error);
    return '通知の準備に失敗しました';
  }
};
