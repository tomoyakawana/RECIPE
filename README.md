# なに食べたい？

夫婦2人で使う、料理レシピの共有アプリです。iPhone のホーム画面に追加して使う PWA として作り、実際に毎日使っています。

レシピサイトや YouTube の URL・写真・文章から、AI でレシピを取り込めます。食べたい料理はリクエストに入れ、カレンダーで作る日を決めます。献立に迷ったら AI が候補を出し、相手が買い物リストに足したものは通知で届きます。

- **利用者**：自分と妻の2人（どちらも iPhone）
- **体制**：1人で企画・設計・開発・運用
- **費用**：0円（すべて無料枠の範囲で運用）
- **バージョン**：[最新のリリース](https://github.com/tomoyakawana/RECIPE/releases/latest)（[これまでの一覧](https://github.com/tomoyakawana/RECIPE/releases)）

> 新規登録は閉じているため、本番のアプリは2人のアカウントでしか使えません。

| レシピ一覧 | レシピ詳細 | AI で取り込む | リクエスト |
|:---:|:---:|:---:|:---:|
| <img src="docs/external/images/01-recipe-list.png" width="200" alt="レシピ一覧"> | <img src="docs/external/images/02-recipe-detail.png" width="200" alt="レシピ詳細"> | <img src="docs/external/images/03-recipe-add.png" width="200" alt="レシピの追加（URL から AI で取り込む）"> | <img src="docs/external/images/04-request.png" width="200" alt="リクエスト（カレンダー）"> |

※ スクリーンショットは、開発用のダミーデータで撮影したものです。v1.1 のころの画面なので、今の画面とは一部違います。

---

## 主な機能

| 画面 | できること |
|---|---|
| **レシピ** | 写真付きの一覧・検索、タグ・お気に入り・「⏱ 20分以内」での絞り込み。詳細では材料・作り方と、夫婦で共有する「ひとことメモ」を見られる |
| **追加・編集** | **AI で取り込む**：レシピサイトや YouTube の動画の URL、写真（スクショ）、コピーした文章から、料理名・材料・作り方・タグを読み取って入力欄に入れる。保存は人が確認してから。料理名だけで「新規リクエスト」もできる |
| **リクエスト** | 食べたい料理を入れて、カレンダーで作る日を決める。作ったら「作った！」で記録する |
| **献立の提案** | 明日から5日分の空いている日に、何を作るかを AI が理由付きで提案する。登録済みのレシピなら、そのままリクエストに入れられる |
| **シークレットモード** | 予定（作る日）を相手に隠す。妻の「何をいつ作るかはサプライズにしたい」という要望から作った |
| **おつかい** | 買い物リストと、夫婦で共有するメモ（シークレットモードがオフの人だけ）。リクエストに入れた料理の材料を、まとめて買い物リストに足せる |
| **作ったご飯** | 作った記録の一覧 |
| **通知** | 相手が買い物リストに足した・買った、料理をリクエストしたことを、iPhone の通知で知らせる（端末ごとにオン・オフ） |

## 技術

| 分類 | 使っているもの | 選んだ理由 |
|---|---|---|
| フロント | React 19 / TypeScript / Vite / Tailwind CSS v4 | React は実務で経験がある。TypeScript はこのアプリで新しく身につけた |
| PWA | vite-plugin-pwa / Web Push | ネイティブアプリ（Swift など）は配布に有料の登録が必要で、「費用0円」と両立しないため。通知も、ホーム画面に追加した PWA なら iPhone に届く |
| データ取得 | TanStack Query | キャッシュ・再取得・保存中の状態を任せる。サーバーを正として、端末側はキャッシュとして扱う（iOS の Safari は端末の保存データを消すことがあるため） |
| バックエンド | Supabase（PostgreSQL・認証・Storage・Edge Functions〈Deno〉） | 中身が PostgreSQL で、SQL の知識がそのまま使える。自前のサーバーを持たずに済む |
| AI | Gemini API | レシピの読み取りと献立の提案に使う。文章・写真・動画を同じ API で渡せる。出力の形を JSON のスキーマで決めて返させる |
| ホスティング | Cloudflare Pages | main は本番、それ以外のブランチはプレビューとして自動でデプロイ |
| テスト | Vitest / React Testing Library / Playwright | 関数・画面・ブラウザ全体の3段で確かめる。DB は SQL のテストで確かめる |
| CI | GitHub Actions | PR のたびに lint・ビルド（型チェック）・単体と画面のテスト・SQL のテスト・E2E テスト・Edge Function（読み取りと提案）の型チェック |

### 構成

```mermaid
flowchart LR
  iPhone["iPhone<br/>（ホーム画面の PWA）"] -->|画面の配信| CF["Cloudflare Pages"]
  iPhone -->|データの読み書き<br/>（RLS で保護）| DB[("Supabase<br/>PostgreSQL・認証")]
  iPhone -->|写真<br/>（非公開・期限付き URL）| ST[("Supabase<br/>Storage")]
  iPhone -->|レシピの読み取り・献立の提案・通知| EF["Supabase<br/>Edge Functions"]
  EF -->|許可したサイトだけ| Sites["レシピサイト"]
  EF -->|API キーはここだけ| Gemini["Gemini API"]
  EF -->|Web Push| Push["プッシュサービス"]
  Push -->|通知| Partner["相手の iPhone"]
```

## 工夫したところ

### AI の読み取りを安定させる
- URL から取り込むときは、ページの HTML を丸ごと AI に渡さず、レシピサイトが載せている**構造化データ（schema.org の JSON-LD）を先に取り出して、必要な部分だけ渡す**。読み取りが速く、正確になり、無料枠の消費も減る
- AI の返す形は JSON のスキーマで決め、受け取った後も **Zod で検証**する。形が崩れた結果がフォームに入らないようにしている
- 読み取った結果はフォームに入れるだけで、保存は人が確認してから
- 献立の提案は、品数と候補を**先にルールで絞ってから** AI に選ばせる。最近作ったものは候補から外し、候補にないものを返してきたら捨てる

### セキュリティ
- **SSRF 対策**：サーバーが外部の URL を取りに行くので、取りに行く先を**許可リストの5サイトだけ**（DELISH KITCHEN・クックパッド・クラシル・Nadia・キッコーマン）にしている。https だけを許可し、リダイレクトの行き先も1回ずつ確かめる。タイムアウトと読み込むサイズの上限も付けている。YouTube はページを取りに行かず、動画の URL だけを Gemini に渡す
- **秘密情報はサーバー側だけ**：Gemini の API キーと通知の秘密鍵は Edge Function の Secrets にだけ置き、フロントにも git にも入れない
- **DB の権限**：すべてのテーブルに RLS を有効にし、GRANT もテーブルごとに必要な分だけ付けている。DB 関数は実行できるロールを絞っている
- **新規登録は閉じている**：アカウントは夫婦の2つだけ
- 本番に出す前のチェックリストを用意して、機能を足すたびに確認している（[docs/decisions/security-checklist.md](docs/decisions/security-checklist.md)）

### 費用0円で運用する
- 料金・無料枠は変わるので、決めるときは公式のページで確かめて記録している
- AI の取り込みは、写真よりデータの小さい「文章」や「URL」から読めるようにして、無料枠を節約している

### 本番のデータを守る3段の環境

| 環境 | 画面 | DB・Edge Function | データ |
|---|---|---|---|
| ローカル | `npm run dev` | 手元の Supabase（Docker） | ダミー |
| ステージング | Cloudflare Pages のプレビュー（main 以外のブランチ） | ステージング用の Supabase | ダミー |
| 本番 | Cloudflare Pages（main） | 本番の Supabase | 夫婦の実際のデータ |

- 開発中も、プレビューを iPhone で確かめるときも、本番のデータ（妻の予定など）に触れない
- DB の変更は、すべてマイグレーションのファイルで管理する
- Supabase の無料プランには自動のバックアップがないので、週1回 Mac で本番の DB と写真を書き出している。ローカルに戻せることも確かめた（[docs/decisions/backup.md](docs/decisions/backup.md)）

### テスト

| 種類 | 何を確かめるか | 場所 |
|---|---|---|
| 単体 | 日付の計算（日本時間・月末・うるう年）、DB の行から画面の形への変換、エラーの文言 | `src/test/` |
| 画面 | シークレットモードでボタンが変わること、日本語の変換中の Enter で追加されないことなど | `src/test/` |
| SQL | DB 関数・制約・権限。素の PostgreSQL にマイグレーションから流し、「相手の設定は読めない」「未ログインは何もできない」などを確かめる | `supabase/tests/` |
| E2E | 一番大事な流れ（ログイン → レシピの追加 → リクエスト → 作った！ → 記録に残る）を、WebKit の iPhone の画面で通す | `e2e/` |

- すべて CI で動く。E2E は CI の中にローカルの Supabase を立ち上げるので、本番にはつながらない
- SQL・E2E のテストを CI に入れるときは、**わざと壊して、ちゃんと落ちることも確かめた**

## 開発の進め方

1人の開発でも、チームでの開発と同じ流れで進めています。

1. やることは **GitHub の Issue** で管理する。目的ごとに親の Issue を作って作業を子としてぶら下げ、優先度のラベルとマイルストーン（バージョン）を付ける
2. **develop から Issue ごとのブランチ**を切って実装する
3. **develop への PR**：[テンプレート](.github/pull_request_template.md)に沿って書き、CI が通ったらマージする。DB や Edge Function の変更は、先にステージングへ反映する
4. **リリース**：develop のプレビュー（ステージング）で確認してから、develop → main の PR で本番に出す。バージョンを上げ、タグと [GitHub の Release](https://github.com/tomoyakawana/RECIPE/releases) を作る。手順は [docs/decisions/dev-process.md](docs/decisions/dev-process.md)
5. **決めたことは理由と一緒に記録する**（[HANDOFF.md](HANDOFF.md) と [docs/decisions/](docs/decisions/)）。後から「なぜこうしたか」をたどれるようにしている

AI コーディングアシスタント（Claude Code）と一緒に開発しています。設計と判断は自分で行い、急いで使えるようにしたい機能は実装を任せ、身につけたい部分は自分で書いてレビューしてもらっています。Claude 向けの作業ルールは [CLAUDE.md](CLAUDE.md) にあります。

## ディレクトリ構成

```
src/
  pages/        画面（1画面1フォルダ）
  components/   共通の部品・レイアウト
  api/          Supabase とのやり取り
  contexts/     ログイン状態・トーストなど、アプリ全体で使うもの
  hooks/ utils/ types/
  test/         単体・画面のテスト（Vitest）
  sw.ts         Service Worker（キャッシュ・通知の受け取り）
e2e/            E2E テスト（Playwright）
scripts/        本番のバックアップ（backup.sh）と、週1回の自動実行の設定の見本
supabase/
  migrations/   DB のマイグレーション
  functions/    Edge Function（AI の読み取り：parse-recipe、献立の提案：suggest-menu、通知：notify-partner）
  tests/        SQL のテスト
  seed.sql      ローカル用のダミーデータ（ステージング用は staging-seed.sql）
docs/
  external/     外部設計（機能・画面）
  internal/     内部設計（DB）
  decisions/    設計判断とその理由（テーマごと）
  SETUP.md      開発環境の構築手順
.github/        CI（GitHub Actions）・PR のテンプレート
```

## ドキュメント

| ファイル | 中身 |
|---|---|
| [docs/external/FEATURES.md](docs/external/FEATURES.md) | 機能定義書（機能の一覧と共通のルール。各機能は `features/` に1機能1ファイル） |
| [docs/external/DESIGN.md](docs/external/DESIGN.md) | 設計書（画面の一覧と遷移） |
| [docs/internal/DATABASE.md](docs/internal/DATABASE.md) | DB 設計書（ER 図・テーブル定義・DB 関数・権限） |
| [docs/SETUP.md](docs/SETUP.md) | 開発環境の構築手順（ローカルの Supabase、ステージング環境、iPhone からの確認、困ったとき） |
| [docs/decisions/backup.md](docs/decisions/backup.md) | 本番のバックアップと、万が一のときの戻し方（週1回の自動実行、ローカルに戻す手順、本番が消えたときにやり直す設定の一覧） |
| [HANDOFF.md](HANDOFF.md) | 前提（何を作るか・絶対条件・技術選定）と、設計判断の目次 |
| [docs/decisions/](docs/decisions/) | 設計判断とその理由（テーマごと）、本番反映の記録、リリースの手順 |
| [REQUIREMENTS.md](REQUIREMENTS.md) | 動作環境・外部サービスの要件の検討メモ |
| [CLAUDE.md](CLAUDE.md) | AI コーディングアシスタント向けの作業ルール |
