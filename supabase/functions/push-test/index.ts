/**
 * push-test：Web Push が届くかを試すための関数（#12 の PoC）
 * 画面から、その端末の通知の宛先（subscription）を受け取り、同じ宛先にすぐ1件送り返す
 * DB は使わない。PoC が終わったら消す（本番の形は、相手の宛先を DB から読んで送る）
 *
 * 呼び出し：supabase.functions.invoke('push-test', { body: { subscription } })
 * 返り値  ：成功 { ok: true } ／ 失敗 { error: '日本語のメッセージ' }
 */
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import * as webpush from '@negrel/webpush';
import { z } from 'zod';

// ブラウザの PushSubscription.toJSON() の形（endpoint：送り先の URL、keys：中身を暗号化するための鍵）
const InputSchema = z.object({
  subscription: z.object({
    endpoint: z.url({ protocol: /^https$/ }),
    keys    : z.object({ p256dh: z.string(), auth: z.string() }),
  }),
});

// 送る側（アプリのサーバー）の準備。鍵は Secrets（ローカルは supabase/functions/.env）の VAPID_KEYS に JSON で入れてある
const loadAppServer = async () => {
  const raw = Deno.env.get('VAPID_KEYS');
  if (!raw) throw new Error('VAPID_KEYS が設定されていません');
  const vapidKeys = await webpush.importVapidKeys(JSON.parse(raw));
  return webpush.ApplicationServer.new({
    // 通知サービス（Apple など）の管理者が、問題があったときに連絡する先。個人のメールではなく、アプリの URL にする
    contactInformation: 'https://recipe-dph.pages.dev',
    vapidKeys,
  });
};

export default {
  fetch: withSupabase({ auth: 'user' }, async req => {
    if (req.method !== 'POST') return Response.json({ error: 'POST で呼んでください' }, { status: 405 });

    const input = InputSchema.safeParse(await req.json().catch(() => null));
    if (!input.success) return Response.json({ error: '通知の宛先の形が正しくありません' }, { status: 400 });

    try {
      const appServer = await loadAppServer();
      const subscriber = appServer.subscribe(input.data.subscription);
      // 中身は sw.ts の PushPayload の形（title・body・url）
      await subscriber.pushTextMessage(
        JSON.stringify({ title: 'なに食べたい？', body: '🔔 通知のテストです', url: '/settings' }),
        {},
      );
      return Response.json({ ok: true });
    } catch (error) {
      // 失敗の中身（通知サービスの返事など）はログにだけ出す
      console.error('[push-test]', error);
      return Response.json({ error: '通知を送れませんでした' }, { status: 502 });
    }
  }),
};
