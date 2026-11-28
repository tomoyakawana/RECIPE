import { supabase } from './supabaseClient';
import { type PushTarget } from '../api/push';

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

/** 通知の準備で、利用者に見せる文言付きのエラー（画面ではこの message をそのまま出す） */
export class PushSetupError extends Error {}

/** この端末で通知を使えるか（iPhone の Safari のまま開いている・古い iOS などでは使えない） */
export const isPushSupported = (): boolean =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

// ブラウザの宛先（PushSubscription）から、DB に入れる3つを取り出す
const toTarget = (subscription: PushSubscription): PushTarget => {
  const { keys } = subscription.toJSON();
  return { endpoint: subscription.endpoint, p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' };
};

/** この端末のブラウザにある宛先の endpoint。なければ null */
export const getThisDeviceEndpoint = async (): Promise<string | null> => {
  if (!isPushSupported()) return null;
  // ready ではなく getRegistration：Service Worker がない（npm run dev など）ときに、待ち続けず undefined を返す
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  return subscription?.endpoint ?? null;
};

/** 通知の許可を求めて、この端末の宛先を作る（もうあれば、それを使う）。ボタンを押した流れの中で呼ぶ */
export const subscribeThisDevice = async (): Promise<PushTarget> => {
  if (!isPushSupported()) {
    throw new PushSetupError('この画面では通知を使えません。iPhone は、ホーム画面に追加したアプリから開いてください');
  }
  // ビルドのときに公開鍵が入っていない（Cloudflare の変数の入れ忘れなど）。PoC でつまずいたので、分けて知らせる
  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new PushSetupError('通知の設定（公開鍵）がありません。開発者に知らせてください');

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new PushSetupError('通知が許可されていません。iPhone の「設定」→「通知」から許可してください');
  }

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription()
    ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(publicKey) });
  return toTarget(subscription);
};

/** この端末の宛先を解除する。endpoint を返す（DB から消すのに使う）。もともとなければ null */
export const unsubscribeThisDevice = async (): Promise<string | null> => {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  await subscription.unsubscribe();
  return subscription.endpoint;
};
