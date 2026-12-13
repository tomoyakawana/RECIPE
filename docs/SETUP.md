# 開発環境の構築手順

「なに食べたい？」をローカルで動かすための手順。アプリの概要は [README](../README.md) を参照。

## 開発

```bash
npm install      # 初回のみ
npm run dev      # 開発サーバー（http://localhost:5173）
npm run build    # 本番ビルド（dist/ に出力。PWA の Service Worker もここで生成）
npm run preview  # ビルド結果をローカルで確認
npm run lint     # oxlint による静的チェック
```

PWA（Service Worker）は `npm run dev` では動かない。確認するときは `build` → `preview` を使う。

## ローカルの DB（Supabase）

`npm run dev` は**ローカルの Supabase**（Docker）につなぐ。本番の DB には触らない（理由は [decisions/dev-process.md](decisions/dev-process.md)「ローカルの開発環境」）。
`npm run build`（本番）は今までどおり本番の DB を使う。

```bash
npx supabase start -x logflare,vector  # 起動（Docker Desktop を先に起動しておく。初回はダウンロードで時間がかかる）
npx supabase stop                      # 停止（データは残る）
npx supabase db reset                  # 初期状態に戻す（マイグレーション → supabase/seed.sql のダミーデータ）
npx supabase status                    # URL などの確認
```

- テスト用のユーザー（ローカル専用）：夫役 `otto@example.com`／妻役 `tsuma@example.com`、パスワードはどちらも `password123`
- 管理画面（Studio）：http://127.0.0.1:54323
- **どちらにつながっているかの見分け方**：設定画面のメールアドレスが `@example.com` ならローカル

### 初回の設定（`.env.development.local`、Git には入れない）

`npm run dev` のときだけ読まれ、`.env.local`（本番の接続先）より優先される。

```bash
eval "$(npx supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY)=')"
printf 'VITE_SUPABASE_URL=http://%s.local:54321\nVITE_SUPABASE_PUBLISHABLE_KEY=%s\n' "$(scutil --get LocalHostName)" "$PUBLISHABLE_KEY" > .env.development.local
```

URL を `127.0.0.1` ではなく Mac の名前にしているのは、iPhone（`npm run dev -- --host`）からも同じ設定でつながるようにするため。

### AI 取り込みをローカルで使うとき（任意）

キーを置かなければ、AI 取り込みだけ使えない（ほかは動く）。使うときは、キーを画面に出さずにファイルへ書いてから、Supabase を起動し直す。

```bash
read -rs "KEY?Gemini の API キー: " && printf 'GEMINI_API_KEY=%s\n' "$KEY" > supabase/functions/.env && unset KEY
npx supabase stop && npx supabase start -x logflare,vector
```

`supabase/functions/.env` は Git に入れない（`.gitignore` 済み）。

## ローカルの画面が表示されないとき

開発サーバーとローカルの Supabase は、Mac を再起動したりターミナルを閉じたりすると止まる。上から順に確かめる。

```bash
# 1. 開発サーバー（5173 番）が動いているか。node の行が出れば動いている。何も出なければ止まっている
lsof -nP -iTCP:5173 -sTCP:LISTEN
npm run dev -- --host                  # 止まっていたら起動（iPhone からも見られる形）

# 2. ローカルの Supabase が動いているか。URL の一覧が出れば動いている。エラーなら止まっている
npx supabase status
npx supabase start -x logflare,vector  # 止まっていたら起動（Docker Desktop を先に起動しておく）
```

画面は出るのにデータが出ない・ログインできないときは、2（Supabase）の方を疑う。

## ステージング環境（#77）

develop のプレビュー（https://develop.recipe-dph.pages.dev）が使う、**本番とは別の Supabase**。本番のデータは見えず、試した操作も本番に入らない。理由と判断は [decisions/dev-process.md](decisions/dev-process.md)「ステージング環境」。

- 無料プランなので、**1週間使わないと止まる（Paused）**。使う前にダッシュボードで止まっていないか見て、止まっていれば **Resume project**（データはそのまま。止まってから1年以内なら戻せる）
- ログインのユーザー：夫役 `otto@example.com`／妻役 `tsuma@example.com`。パスワードは**強いもの**（パスワード管理に保存。リポジトリには書かない）
- **どちらにつながっているかの見分け方**：設定画面のメールアドレスが `@example.com` ならステージング（またはローカル）

### 作り方（最初の1回だけ）

ターミナルは最後まで同じものを使う（途中で入れた値を、後の手順で使うため）。Docker Desktop を起動しておく（4. の鍵を作るのに使う）。

**1. プロジェクトを作る（ダッシュボード）**
- New project：名前 `recipe-staging`、リージョンは本番と同じ、プランは Free
- DB のパスワードは強いものにして、パスワード管理に保存する
- できたら、ブラウザの URL（`…/project/<ここ>`）から project ref を控えて、ターミナルに入れる

```bash
STAGING_REF=<project ref>     # = の前後に空白を入れない
echo $STAGING_REF             # 入ったか確かめる
```

**本番のプロジェクトと取り違えないように、この後のコマンドには必ず `--project-ref "$STAGING_REF"` を付ける。** `supabase link` はしない（本番につないだままにする）。

**2. 新規登録を閉じる（ダッシュボード）**
- Authentication → Sign In / Providers → **Allow new users to sign up をオフ**

**3. DB を作る**

```bash
npx supabase db push --project-ref "$STAGING_REF" --dry-run   # 何が入るかを先に見る（マイグレーションが全部並ぶはず）
npx supabase db push --project-ref "$STAGING_REF"             # DB のパスワードを聞かれる
```

**4. Edge Function と Secrets**

```bash
# Edge Function（3つ全部）
npx supabase functions deploy --project-ref "$STAGING_REF" --use-api
npx supabase functions list --project-ref "$STAGING_REF"      # parse-recipe・suggest-menu・notify-partner の3つ

# 鍵を置く一時フォルダ（最後に消す）
T=$(mktemp -d)

# Gemini の鍵（本番と同じ鍵。画面に出さずに入れる）
read -rs "KEY?Gemini の API キー: " && printf 'GEMINI_API_KEY=%s\n' "$KEY" > "$T/gemini.env" && unset KEY
npx supabase secrets set --env-file "$T/gemini.env" --project-ref "$STAGING_REF"

# 通知の鍵（VAPID）は、ステージング用に新しく作る（本番とは分ける）
docker run --rm denoland/deno:2.9.8 run https://jsr.io/@negrel/webpush/0.5.0/cmd/generate-vapid-keys.ts > "$T/vapid.json" 2> "$T/pub.txt"
npx supabase secrets set VAPID_KEYS="$(cat "$T/vapid.json")" --project-ref "$STAGING_REF"
tail -1 "$T/pub.txt"    # 公開用の鍵（7. の Cloudflare で使う。公開してよいもの）

npx supabase secrets list --project-ref "$STAGING_REF"        # GEMINI_API_KEY と VAPID_KEYS の名前があれば OK
```

**5. ログインのユーザーを作る（ダッシュボード）**
- Authentication → Users → Add user → Create new user
- `otto@example.com` と `tsuma@example.com` の2人。**強いパスワード**を付け、**Auto Confirm User をオン**

**6. ダミーのデータを入れる（ダッシュボード）**
- **画面の上のプロジェクト名が `recipe-staging` であることを確かめてから**、SQL Editor に [supabase/staging-seed.sql](../supabase/staging-seed.sql) の中身を貼って Run
- 本番（レシピが入っている DB）で流すと、最初の確認で止まるようにしてある
- Storage に `recipe-images` があることも見る（マイグレーションで作られる）

**7. Cloudflare Pages のプレビューを、ステージングに向ける（画面）**
- Workers & Pages → recipe → Settings → Variables and Secrets
- **Preview** の3つだけを変える（**Production は触らない**）
  - `VITE_SUPABASE_URL`：`https://<STAGING_REF>.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY`：ステージングの Settings → API Keys の publishable key
  - `VITE_VAPID_PUBLIC_KEY`：4. で出た公開用の鍵
- `VITE_` の変数はビルドのときに埋め込まれるので、Deployments から develop の最新を **Retry deployment** する
- Preview の変数は、develop だけでなく、Issue ごとのブランチのプレビューにも効く（どれもステージングにつながる）

**8. 後片付け**

```bash
rm -rf "$T" && unset T STAGING_REF
```

### 確かめること
- develop のプレビューを開き（シークレットウィンドウなど）、5. のユーザーでログインできる
- 設定画面のメールアドレスが `@example.com`、レシピがダミー（肉じゃが・カルボナーラなど）
- 保存・削除しても、本番の画面（https://recipe-dph.pages.dev）は変わらない
- AI の取り込み（URL かスクショ）が動く

## 環境

| 環境 | URL | 使いどころ |
|---|---|---|
| ローカル | http://localhost:5173 / iPhone からは http://&lt;Mac の名前&gt;.local:5173 | 実装しながら確認する |
| プレビュー（develop） | https://develop.recipe-dph.pages.dev | PWA としての動作を iPhone で確かめる。Supabase は**ステージング**（本番のデータは見えない） |
| 本番（main） | https://recipe-dph.pages.dev | 夫婦で実際に使う |

- iPhone からローカルを見るときは `npm run dev -- --host` で起動し、**http://&lt;Mac の名前&gt;.local:5173** を開く（同じ Wi-Fi に接続すること）
  - Mac の名前（Bonjour）で開くので、IP アドレスが変わっても使える。名前は `scutil --get LocalHostName` で確認できる
  - 開けないときは、起動時に表示される `Network:` の URL（IP アドレス）を使う
- develop / main に push すると Cloudflare Pages が自動でデプロイする
- ブランチ運用は Issue ごとのブランチ → develop → main（詳細は [CLAUDE.md](../CLAUDE.md)、リリースの手順は [decisions/dev-process.md](decisions/dev-process.md)「バージョン」）

設計方針や経緯は [HANDOFF.md](../HANDOFF.md)（目次から [decisions/](decisions/) へ）、作業ルールは [CLAUDE.md](../CLAUDE.md) を参照。
