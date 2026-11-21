# 通知（Web Push）

[← 目次（HANDOFF.md）](../../HANDOFF.md)

## 通知機能（川名さんの要望、2026-10-22 記録、未実装）

**やりたいこと：** 買い物リストで食材を「買った」にしたら、**相手のスマホに通知**が届く（例：「🛒 牛乳を買いました」）。二重に買うのを防ぐ。

**iPhone の PWA の条件（作るときに一次情報で再確認する）**
- PWA の通知（Web Push）は **iOS 16.4 以降で、ホーム画面に追加したアプリだけ**が受け取れる。Safari で開いたままでは届かない
- 通知の許可は、アプリの中で**ボタンを押してもらってから**求める必要がある（自動で許可を求めることはできない）

**必要になるもの**
- 端末ごとの通知の宛先（push subscription）を DB に保存するテーブル（ユーザーごと・端末ごと、RLS は本人のみ）
- Service Worker に、通知を受け取って表示する処理（vite-plugin-pwa の設定変更が必要になる見込み）
- 「買った」にチェックが入ったら、Edge Function から相手の端末に送る（DB の変更をきっかけにする方法か、フロントから呼ぶ方法かは作るときに決める）
- 通知を送るための鍵（VAPID キー）を Supabase の Secrets に置く

**費用：** Web Push 自体は無料の仕組みで、Edge Function の無料枠で動く見込み。作るときに一次情報で確認する

**作るときに決めること**
- 誰に送るか（相手だけ／自分にも）
- 何品もまとめて買ったとき、1品ずつ通知するか、まとめて1回にするか
- 通知のオン・オフを設定画面で切り替えられるようにするか

**順番：** 買い物リストを DB につないでから（モックのままだと、相手の画面に変更が届かないため）。Realtime（相手の画面への即時反映）とあわせて考える

## PoC の前に確かめたこと（2026-11-21、#12）

一次情報で確かめた。**確かめていないことは、そう書いてある。** PoC と実機で確かめるまでは、ここに書いたことは見込み。

### iPhone の条件（WebKit のブログ「Web Push for Web Apps on iOS and iPadOS」、2023-02）
- iOS 16.4 以降。**ホーム画面に追加した Web アプリだけ**が、通知の許可を求められる
- manifest の `display` が `standalone` か `fullscreen` であること（今の設定は `standalone` なので満たす）
- 許可は**利用者の操作（ボタンを押すなど）に応えて**求める
- 送る先は Apple の通知サービス（`*.push.apple.com`）。**Apple Developer Program（有料）は不要**
- バッジ（アイコンの数字）の API も使える
- 確かめていないこと：届いた通知を毎回画面に出さないといけないか（出さないと罰があるか）、ペイロードの大きさの上限、通知のボタン。Apple の開発者向けの文書は、本文を読み込めなかった。ブログは 2023 年のもので、今の iOS で変わっていないかは PoC で確かめる

### Edge Function（Deno）から送る
- **候補：`jsr:@negrel/webpush`（0.5.0）**。「Deno などの Web 互換のランタイム向け」の Web Push のライブラリ（RFC 8291・8292）。Web の標準の暗号（SubtleCrypto）だけで動き、外部への依存は `@std/` と `http-ece` だけ
  - 使い方（リポジトリの例より）：VAPID の鍵（JWK の JSON）を `importVapidKeys` → `ApplicationServer.new({ contactInformation, vapidKeys })` → `appServer.subscribe(ブラウザの subscription)` → `pushTextMessage(JSON の文字列, { ttl, urgency })`
  - 宛先が無効になったとき（410）は `PushMessageError` の `isGone()` が true。その宛先は消す
  - 鍵を作るスクリプト（`cmd/generate-vapid-keys.ts`）は、鍵の JSON を標準出力に、ブラウザに渡す公開鍵（applicationServerKey）を標準エラーに出す
  - **注意**：README に「暗号の専門家のレビューは受けていない」とある。2人で使う買い物の通知なので受け入れる（送るのは品物の名前だけ）
- `web-push`（npm）は Node.js 向けと書いてあり、Deno での動作の記載はない。Supabase の Edge Function は `npm:` で読み込めるが、Node の `https` を使うので動くかは**確かめていない**。@negrel/webpush が動かなかったときの次の候補
- Supabase の公式の例（push-notifications）は、Expo と FCM（スマホのネイティブアプリ向け）だけで、Web Push の例はない
- `contactInformation`（VAPID の `sub`）は、通知サービスの管理者からの連絡先。`mailto:` か https の URL。**個人のメールアドレスを入れたくないので、アプリの URL（`https://recipe-dph.pages.dev`）にする案**。Apple が URL で受け付けるかは PoC で確かめる

### Service Worker（vite-plugin-pwa 2.0.0。手元に入っている版）
- 通知を受け取るには、Service Worker に `push`（届いたら表示）と `notificationclick`（押したらアプリを開く）の処理を自分で書く必要がある。今の `generateSW`（全部自動で作る）では書けないので、**`injectManifest`**（自分で書いた `src/sw.ts` に、キャッシュする一覧だけを入れてもらう）に変える
  - 設定：`strategies: 'injectManifest'`、`srcDir: 'src'`、`filename: 'sw.ts'`
  - `src/sw.ts` に最低限：`precacheAndRoute(self.__WB_MANIFEST)`、`cleanupOutdatedCaches()`（`workbox-precaching`）
  - 今の `registerType: 'autoUpdate'` を続けるには、`self.skipWaiting()` と `clientsClaim()`（`workbox-core`）を書く必要がある（書かないと、新しい版が自動で切り替わらない）
  - TypeScript：`declare let self: ServiceWorkerGlobalScope`。lib に `WebWorker` が要る。今の `tsconfig.app.json` の lib は `["ES2023", "DOM"]` なので、Service Worker 用の tsconfig を分けるか、lib に足すかを決める
  - 入れるもの：`workbox-precaching`、`workbox-core`（`-D`）
  - 今の設定に `workbox:`（実行時のキャッシュなど）は書いていないので、移すものはない
- v2.0.0 のリリースノートに、injectManifest の変更は書かれていない（Node 20.19.0 以上が必要。手元は 24）。ドキュメントのサイトは v1.2.0 の表示なので、少し古い可能性がある

### 試す場所
- Web Push は **HTTPS** のページでしか使えない。ローカル（`http://<Mac の名前>.local:5173`）の iPhone では試せない
- **Cloudflare のプレビュー（このブランチの URL）を iPhone のホーム画面に追加して**試す。PoC の Edge Function（`push-test`）と VAPID の Secrets は本番の Supabase に置くことになる（DB は触らない）

### 費用
- Web Push と Apple の通知サービスは、使うのに料金がかからない（Apple Developer Program も不要）
- Edge Function の呼び出しは、足した・買ったの回数だけ。Supabase の無料枠の上限は**今回は確かめていない**（作る段階で一次情報で確かめる）
