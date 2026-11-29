import { supabase } from '../utils/supabaseClient';

/**
 * 通知の宛先（push_subscriptions、#12）の読み書き
 * RLS で「自分の宛先だけ」読める・足せる・消せる。相手の宛先は見えない（相手に送るのは Edge Function）
 */

// 宛先の中身（ブラウザの PushSubscription から取り出したもの）
export type PushTarget = {
  endpoint: string;   // 通知サービスの宛先の URL
  p256dh  : string;   // 通知の中身を暗号化するための、端末側の鍵
  auth    : string;
};

/** この端末の宛先が、DB に保存されているか（保存されていれば、通知はオン） */
export const fetchIsSubscribed = async (endpoint: string): Promise<boolean> => {
  const { data, error } = await supabase
    .from('push_subscriptions')
    .select('id')
    .eq('endpoint', endpoint)
    .maybeSingle();
  if (error) throw error;
  return data !== null;
};

/** 宛先を保存する。同じ宛先がもうあれば何もしない */
export const savePushSubscription = async (target: PushTarget): Promise<void> => {
  const { error } = await supabase
    .from('push_subscriptions')
    // ignoreDuplicates：endpoint が同じ行があれば、書き換えずにそのまま（insert … on conflict do nothing）
    .upsert(target, { onConflict: 'endpoint', ignoreDuplicates: true });
  if (error) throw error;
};

/** 宛先を消す（通知をオフにしたとき・ログアウトしたとき） */
export const deletePushSubscription = async (endpoint: string): Promise<void> => {
  const { error } = await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint);
  if (error) throw error;
};

/** 相手に知らせる内容（Edge Function notify-partner の入力と同じ形） */
export type NotifyInput =
  | { kind: 'added'; itemId: string }               // 手で1品足した
  | { kind: 'bought'; itemId: string }              // 買った
  | { kind: 'addedFromRequests'; count: number }    // リクエストの材料から、まとめて足した
  | { kind: 'requested'; recipeId: string };        // 「🙋 食べたい！」でリクエストした（#82）

/** 相手の端末に通知を送ってもらう（Edge Function notify-partner） */
export const notifyPartner = async (input: NotifyInput): Promise<void> => {
  const { error } = await supabase.functions.invoke('notify-partner', { body: input });
  if (error) throw error;
};
