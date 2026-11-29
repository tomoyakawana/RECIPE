/**
 * notify-partner：買い物リストの変更と、食べたいもののリクエストを、相手の端末に通知する（#12・#82）
 *
 * ① 何が起きたか（足した・材料から追加した・買った・リクエストした）を受け取る
 * ② 品物の名前・料理名は DB から読み直す（画面から来た文字は使わない）
 * ③ 相手（自分以外の利用者）の宛先を読み、全部に送る。無効になった宛先（410）は消す
 * 決めごと：docs/decisions/notifications.md「本番の形の決めごと」
 *
 * 呼び出し：supabase.functions.invoke('notify-partner', { body: { kind: 'added', itemId } })
 * 返り値  ：成功 { sent: 送れた件数 } ／ 失敗 { error: '日本語のメッセージ' }
 */
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import * as webpush from '@negrel/webpush';
import { z } from 'zod';

// 何が起きたか。kind によって、ほかに要る項目が変わる
const InputSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('added'), itemId: z.uuid() }),                         // 手で1品足した
  z.object({ kind: z.literal('bought'), itemId: z.uuid() }),                        // 買った（チェックを付けた）
  z.object({ kind: z.literal('addedFromRequests'), count: z.int().min(1).max(200) }), // リクエストの材料から、まとめて足した
  // recipeId は z.guid()：DB の uuid 型と同じく、8-4-4-4-12 の形なら通す（ローカルのダミーのレシピは、決まりどおりの UUID ではないため）
  z.object({ kind: z.literal('requested'), recipeId: z.guid() }),                   // 「🙋 食べたい！」でリクエストした（#82）
]);
type Input = z.infer<typeof InputSchema>;

// 送る側（アプリのサーバー）の準備。VAPID の鍵は Supabase の Secrets（VAPID_KEYS）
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

// 通知の本文。買い物リストは品物の名前だけ（料理名は出さない）。リクエストは料理名
const toBody = (input: Input, name: string | null): string => {
  switch (input.kind) {
    case 'added':             return `🛒 ${name}が追加されました`;
    case 'bought':            return `✅ ${name}を買いました`;
    case 'addedFromRequests': return `🛒 リクエストの材料が ${input.count} 品追加されました`;
    case 'requested':         return `🍽️ ${name}がリクエストされました`;
  }
};

// 押したときに開く画面。リクエストはリクエスト画面、それ以外はメモ画面（買い物リスト）
const toUrl = (input: Input): string => (input.kind === 'requested' ? '/todo' : '/memo');

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return Response.json({ error: 'POST で呼んでください' }, { status: 405 });

    const parsed = InputSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return Response.json({ error: '通知の内容の形が正しくありません' }, { status: 400 });
    const input = parsed.data;

    // ② 品物の名前・料理名。ctx.supabase は本人の権限なので、RLS がそのまま効く
    let name: string | null = null;
    if (input.kind === 'added' || input.kind === 'bought') {
      const { data, error } = await ctx.supabase.from('shopping_items').select('name').eq('id', input.itemId).maybeSingle();
      if (error) {
        console.error('[notify-partner] 品物', error);
        return Response.json({ error: '品物を読めませんでした' }, { status: 500 });
      }
      if (!data) return Response.json({ error: '品物が見つかりません' }, { status: 404 });
      name = data.name;
    }
    if (input.kind === 'requested') {
      // 削除済みのレシピには送らない
      const { data, error } = await ctx.supabase
        .from('recipes')
        .select('title')
        .eq('id', input.recipeId)
        .is('deleted_at', null)
        .maybeSingle();
      if (error) {
        console.error('[notify-partner] レシピ', error);
        return Response.json({ error: 'レシピを読めませんでした' }, { status: 500 });
      }
      if (!data) return Response.json({ error: 'レシピが見つかりません' }, { status: 404 });
      name = data.title;
    }

    // ③ 相手の宛先。RLS では自分の宛先しか見えないので、ここだけサーバーの権限（supabaseAdmin）で読む
    // 相手＝自分以外の利用者（2人で使うアプリのため。docs/decisions/notifications.md）
    const { data: targets, error } = await ctx.supabaseAdmin
      .from('push_subscriptions')
      .select('endpoint, p256dh, auth')
      .neq('user_id', ctx.userClaims!.id);
    if (error) {
      console.error('[notify-partner] 宛先', error);
      return Response.json({ error: '通知の宛先を読めませんでした' }, { status: 500 });
    }
    if (targets.length === 0) return Response.json({ sent: 0 });   // 相手が通知をオンにしていない

    const appServer = await loadAppServer();
    // 中身は sw.ts の PushPayload の形。押したら開く画面は toUrl で決める
    // タイトルはアプリ名。iPhone は2行目に「from アプリ名」を自分で付けるので、アプリ名が2回出るのは承知のうえ
    // 「何の知らせか」をタイトルにする案・空にする案も iPhone で試したうえで、1行目はアプリ名にすると決めた（docs/decisions/notifications.md）
    const payload = JSON.stringify({ title: 'なに食べたい？', body: toBody(input, name), url: toUrl(input) });

    // 端末ごとに送る。1つ失敗しても、ほかには送る（allSettled：全部終わるまで待ち、成功・失敗をそれぞれ返す）
    const results = await Promise.allSettled(targets.map(async target => {
      try {
        const subscriber = appServer.subscribe({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } });
        await subscriber.pushTextMessage(payload, {});
      } catch (error) {
        // 宛先が無効（410：通知を切った・アプリを消したなど）なら、DB から消す。次からは送らない
        if (error instanceof webpush.PushMessageError && error.isGone()) {
          await ctx.supabaseAdmin.from('push_subscriptions').delete().eq('endpoint', target.endpoint);
        }
        throw error;
      }
    }));

    const failed = results.filter(r => r.status === 'rejected');
    failed.forEach(r => console.error('[notify-partner] 送信', r.reason));
    return Response.json({ sent: results.length - failed.length });
  }),
};
