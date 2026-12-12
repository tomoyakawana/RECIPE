# 本番に出す前のセキュリティチェックリスト（2026-10-21 作成）

[← 目次（HANDOFF.md）](../../HANDOFF.md)

Supabase のような BaaS では、自前のサーバーのコードで守っていたもの（SSAM の FastAPI 側の認証・権限チェック）が、**RLS・GRANT・認証の設定に移る**。設定は「動かす分には困らない」ので、知らないと漏れる。機能を足したとき・main にマージする前に確認する。

## 認証
- [ ] 新規登録が閉じている（`POST /auth/v1/signup` が 422 `signup_disabled` を返す）
- [ ] ユーザーは夫婦の2人だけ（`select count(*) from auth.users` が **2**。2026-10-24 に奥さんのアカウントを作って2人になった）

## DB（新しいテーブル・関数を足したとき）
- [ ] 新しいテーブルに **RLS が有効**になっている
- [ ] 新しいテーブルに、必要な分だけ **GRANT** を付けている（`anon` には付けない）
- [ ] 新しい DB 関数に `security invoker` と `set search_path = ''` を付け、`public` と `anon` から実行権限を外している
- [ ] `npx supabase db advisors --linked --type security` が **0件**

## Edge Functions
- [ ] ユーザーが使う関数は `verify_jwt = true`（`supabase/config.toml`）で、関数内も `withSupabase({ auth: 'user' })` になっている
- [ ] 未ログインで呼ぶと 401 になる（`curl` で公開用キーだけを付けて確認）
- [ ] 外部 API のキーは Supabase の Secrets にだけ置いている（`npx supabase secrets list` で名前を確認）

## 秘密情報
- [ ] **service_role キー**、**DB のパスワード**、**Gemini の API キー**が、フロントのコード・`.env.local` 以外の場所・git に入っていない
- [ ] フロントに置くのは **URL と公開用キー（publishable key）だけ**（これは見られる前提のもの）
- [ ] `.env.local` が git に入っていない（`.gitignore` の `*.local`）

## 依存パッケージ（npm）（2026-12-12〜、#102）
- [ ] `npm audit --omit=dev`（アプリの中に入るもの）が **0件**
- [ ] `npm audit`（ビルドの道具も含む全部）で、新しく増えたものがないか見る。直すときは `npm audit fix`（**`--force` は付けない**）

**#102 の判断（2026-12-12）**

| 判断 | 理由 |
|---|---|
| react-router の high 2件（GHSA-2rq8-3rm6-2w8f・GHSA-qhgm-jj2j-75wj）は、このアプリには当てはまらない | Advisory の対象は Framework Mode（SSR）と RSC Mode。このアプリは `App.tsx` の `<BrowserRouter>`（Declarative Mode、ブラウザの中だけで画面を切り替える）なので、どちらにも当てはまらない |
| それでも 8.4.0 → 8.5.4 に上げた | 当てはまらなくても、警告が出たままだと新しい警告に気づきにくい。パッチ版の更新で、画面の移動はローカルで確認した |
| `package.json` の下限も `^8.5.4` に上げた | ロックファイルだけ上げても、`^8.4.0` のままだと「直る前の版でもよい」という意味が残る |
| `npm audit fix` で、ビルドの道具（cross-spawn・fast-uri・serialize-javascript・terser）も一緒に上げた | 同じ仕組みで、範囲内の版に上がるだけ。cross-spawn の critical は Windows だけの問題。どれもビルドのときに動くだけで、iPhone に届くアプリの中には入らない |
| vite-plugin-pwa の系統（glob・minimatch・workbox-build）の moderate 4件は直していない | `npm audit fix --force` は vite-plugin-pwa を 2.0.0 → 1.1.0 に**下げる**案を出す。下げると PWA の作りが変わるおそれがあるので、vite-plugin-pwa の新しい版を待つ。ビルドの道具なので、アプリの中には入らない |

**Dependabot（GitHub が依存の脆弱性を知らせる仕組み）は、2026-12-12 時点でオフ。** 今回は `npm audit` を手で見て気づいた（#40 で道具を入れたとき）。オンにするかは別に考える

## 運用
- [ ] **CI（GitHub Actions）が ✅** になっている（PR の画面、または Actions タブ）
- [ ] マイグレーションはコミット済みのものだけを `db push` している
- [ ] マイグレーションを足したら、[docs/internal/DATABASE.md](../../docs/internal/DATABASE.md) も直している
- [ ] ダッシュボードや DBeaver でスキーマを直接変えていない
- [ ] 画面を足したり、画面の移り方を変えたりしたら、[docs/external/DESIGN.md](../../docs/external/DESIGN.md) も直している
- [ ] 機能を足したり、機能のルール・文言を変えたりしたら、[docs/external/features/](../../docs/external/features/) も直している（機能を足したら [FEATURES.md](../../docs/external/FEATURES.md) の一覧にも1行足す）
