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

## PoC の結果（2026-11-23、#12）

**通知は届いた。** Edge Function（`push-test`）から `@negrel/webpush` で送り、受け取って表示するところまで動いた。

| 端末 | どこで開いたか | 結果 |
|---|---|---|
| Mac の Chrome | ローカル（`npx vite build --mode development` → `npx vite preview`、`localhost:4173`）。localhost は HTTPS でなくても安全な場所として扱われる | 届いた（2026-11-21） |
| iPhone | Cloudflare のプレビュー（このブランチの URL）をホーム画面に追加して開く | 届いた（2026-11-23） |

**分かったこと**
- `contactInformation`（VAPID の `sub`）は**アプリの URL のままで、Apple の通知サービスに受け付けられた**。メールアドレスは要らない
- 鍵は**本番とローカルで別にした**。ローカルの鍵は `supabase/functions/.env` と `.env.development.local`（どちらも git に入らない）。本番の鍵は Supabase の Secrets（`VAPID_KEYS`）と、Cloudflare Pages の変数（`VITE_VAPID_PUBLIC_KEY`）
- **Cloudflare Pages の変数は、本番とプレビューで別々に入れる**。最初、本番の方にだけ入れたため、プレビューのビルドで `VITE_VAPID_PUBLIC_KEY` が空になり、`toBytes(undefined)` で失敗した（画面には「通知の準備に失敗しました」としか出ず、原因が分かりにくかった）。`VITE_` の変数はビルドのときに埋め込まれるので、**変数を直したら、デプロイを再試行する**（push は要らない）
- iPhone で、**アプリを開いたまま**でも通知は出た（「送りました」のトーストの数秒後に届く）。通知を押すとアプリが開く
- iPhone のアプリは、前の版のファイルを Service Worker が持ったままのことがある。ビルドを直した後は、ホーム画面のアイコンを消して追加し直すのが確実

**確かめていないこと**
- iOS の版ごとの違い（試したのは、川名さんの iPhone の1台だけ）
- ペイロードの大きさの上限、通知のボタン、バッジ

**本番に残っているもの（PoC のため）**
- Supabase：Edge Function `push-test`、Secrets `VAPID_KEYS`
- Cloudflare Pages：変数 `VITE_VAPID_PUBLIC_KEY`（本番・プレビュー）
- `VAPID_KEYS` と `VITE_VAPID_PUBLIC_KEY` は、本番の形でもそのまま使う。`push-test` は、本番の形を作るときに消す（設定画面の「送る」ボタンも）
- 2026-11-28：コードから `push-test` と「送る」ボタンを消した。本番の `push-test` も 2026-11-29 に消した

**本番の形で直すこと（気づいたこと）**
- 公開鍵が設定されていないときは、「通知の準備に失敗しました」ではなく、それと分かる文言で出す

## 本番の形の決めごと（2026-11-28、#12、川名さん）

### 何を、誰に送るか
| きっかけ | 通知 | 送る先 |
|---|---|---|
| 手で1品足した | 🛒 牛乳が追加されました | 相手だけ |
| 「リクエストの材料から追加」 | **まとめて1件**（例：🛒 リクエストの材料が 10 品追加されました） | 相手だけ |
| 買った（チェックを付けた） | **1品ずつ**（例：✅ 牛乳を買いました） | 相手だけ |
| チェックを外した・消した | 送らない | — |

- **自分には送らない。** 相手は「自分以外の利用者」（2人で使うアプリのため）
- **料理名は出さない。** シークレットモードのオン・オフに関係なく、品物の名前だけ（買い物の通知には料理名が要らない）
- 「材料から追加」だけまとめるのは、1回の操作で何件も鳴ると受け取る側がつらいため。買ったときは1つずつ押すので、1品ずつでよい

### 送るきっかけ：画面から Edge Function（`notify-partner`）を呼ぶ
- 足した・買ったの保存が成功したら、画面から呼ぶ。**通知に失敗しても、買い物リストの操作は失敗にしない**（通知はおまけ）
- 関数には品物の **id** を渡し、名前は関数が DB から読み直す（画面から来た文字をそのまま通知に使わない）
- 選ばなかった案：DB の変更をきっかけにする（トリガー＋pg_net）。どこから変えても漏れなく送れるが、DB の中に関数を呼ぶための鍵を置く必要があり、ローカルで試すのも手間。2人・画面1つのアプリなので、画面から呼べば足りる

### 宛先のテーブル：`push_subscriptions`
- 列：`user_id`・`endpoint`（一意）・`p256dh`・`auth` など。**1人が複数の端末**を持てる（iPhone と Mac など）
- RLS：自分の行だけ読む・足す・消す。相手の宛先は、Edge Function がサーバーの権限で読む
- 宛先が無効になっていたら（送って 410）、関数が消す

### オン・オフ：設定画面の「この端末に通知する」
- オン＝この端末の宛先を保存する、オフ＝消す。`user_settings` に列は足さない（Web Push は端末ごとの仕組みなので、スイッチも端末ごと）
- 宛先が1つもない人には届かない

### 相手の決め方（2026-11-28、`notify-partner`）
- 「相手」を表す列やテーブルはない。**`push_subscriptions` の `user_id` が自分以外の宛先**に送る。押した人は JWT（`ctx.userClaims.id`）から決まるので、なりすませない
- 相手の宛先だけ `supabaseAdmin`（service_role）で読む。品物の名前は本人の権限（`ctx.supabase`、RLS のまま）で読む。強い権限を使う場所を1か所に絞る
- **弱いところ：** 3人目の利用者がいると、その人にも届く（確認用のアカウントなど）。今の利用者は2人だけ。ほかの家庭に配るなら、「家庭（世帯）」の単位で相手を決める必要がある（今は作らない）。本番で新しい登録（サインアップ）を受け付けない設定になっているかは、確かめていない
- 送るのは `Promise.allSettled` で端末ごと。1つ失敗してもほかには送る。410 の宛先は消す

### 通知を押したとき（2026-11-28）
- アプリが開いていれば、前に出して、**画面にメッセージ（`postMessage`）で URL を伝え、MainLayout が React Router で移る**（読み込み直しなし）。開いていなければ、その URL を新しく開く
- 選ばなかった案：`WindowClient.navigate(url)`。ページの読み込み直しになる。iPhone の Safari で動くかも確かめていない
- Mac の Chrome では、通知の左のアイコンは Chrome になる（macOS の決まり。通知を出したアプリのアイコン）。アプリのアイコン（`icon`）は右側に出る。iPhone のホーム画面のアプリでは、左にアプリのアイコンが出た（下の「iPhone での確認」）

## iPhone での確認（2026-11-29）

Cloudflare のプレビューを、川名さんと奥さんの iPhone のホーム画面に追加して確かめた（Supabase は本番）。

- **相手の iPhone に届いた。** 自分の iPhone には届かない。Apple Watch にも届いた
- **左のアイコンは、アプリのアイコン**になった（Mac の Chrome とは違う）
- **押すと、メモ画面に移った**
- 通知は、上から「タイトル」「from アプリ名」「本文」の3行で出る。**2行目の「from アプリ名」は iPhone が付けるもの**で、アプリからは送っていない（ホーム画面に追加したときの名前が出る）

### タイトルはアプリ名にした（川名さん）
「from アプリ名」があるので、タイトルをアプリ名にすると、アプリ名が2回出る。3つの案を iPhone で試してから決めた。

| 案 | 1行目 | 結果 |
|---|---|---|
| 何の知らせか（「買い物リスト」） | 買い物リスト | 選ばなかった。1行目はアプリ名がよい |
| 空（`''`） | iPhone がアプリ名を入れた | 見た目はアプリ名と同じ。ほかの端末でどう出るか分からないので、はっきり書くほうにした |
| **アプリ名（「なに食べたい？」）** | なに食べたい？ | **これにした。** アプリ名が2回出るのは承知のうえ |

- 「1行目にアプリ名、2行目に内容」の形は、iPhone が2行目に「from」を入れるので作れない
- 内容をタイトルにして本文をなくす案（「✅ 牛乳を買いました」と「from アプリ名」の2行）も出したが、1行目はアプリ名がよい、ということで選ばなかった

### 確認中に起きたこと（原因は分かっていない）
- 本番のアプリを開いたら真っ白だった。閉じて開き直したら直った
- プレビューのアプリが読み込み中のまま止まり、読み込み直しにも時間がかかった。しばらくして安定した
- サーバーの側（Cloudflare のページ、Supabase の認証）は、そのとき確かめて、すぐに返事があった。iPhone の側か通信の一時的なものと見ている。また起きたら、Mac の Safari の Web インスペクタでエラーを見る

