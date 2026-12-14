# 開発の進め方（CI・PR のテンプレート・フロントのテスト・SQL のテスト・バージョン・ローカルの開発環境）

[← 目次（HANDOFF.md）](../../HANDOFF.md)

## CI（GitHub Actions）（2026-10-23 導入）

ファイル：[.github/workflows/ci.yml](../../.github/workflows/ci.yml)

| ジョブ | 中身 | いつ動くか |
|---|---|---|
| フロント（lint・テスト・ビルド） | `npm ci` → `npm run lint` → `npm test`（#37〜） → `npm run build`（ビルドの中で TypeScript の型チェックも走る） | PR を出したとき・更新したとき、develop に push したとき |
| Edge Function（型チェック） | Deno で `deno check`（`supabase/functions/parse-recipe`） | 同上 |
| SQL のテスト（#39〜） | `bash supabase/tests/run.sh`（手元と同じ。Docker で PostgreSQL 17 を起動 → マイグレーション → テスト） | 同上（マイグレーションを変えていなくても毎回） |

| 判断 | 理由 |
|---|---|
| 入れた | Claude が毎回手元でやっていたビルド・lint の確認を、GitHub でも二重に行う。**手元に Deno がなく、Edge Function の型チェックが一度もできていなかった**穴を埋める。現場ではほぼ必ずある仕組みで、練習にもなる |
| Issue にしなかった | その場で作って終わる作業だったため（CLAUDE.md ルール8） |
| Node は `.node-version` を読む | 手元・Cloudflare・GitHub の3か所でバージョンをそろえる |
| 手元の Node は Homebrew の `node@24` | `.node-version` は「24」で、CI と Cloudflare は24系の最新を使う。Homebrew の `node` は最新の版（26）に上がってしまうので、24系に固定した `node@24` を使う（2026-12-09、#40。jsdom が Node 24.15 以上を求めたのがきっかけ）。上げるときは `brew upgrade node@24` |
| 権限は読み取りだけ、10分で打ち切り、同じブランチの古い実行は止める | 安全と、待ち時間を減らすため（~~無料枠の節約~~ public になって無料なので、2026-12-12 に理由を直した。#70） |
| ~~SQL のテストは、まだ CI には入れていない~~ → 2026-12-14 に入れた（#39） | ~~2026-10-24 にテストはリポジトリに入った（下記）。CI に入れるには、GitHub 上で PostgreSQL を立ち上げる設定が要る。必要になったら足す~~ → `run.sh` が Docker で PostgreSQL を立ち上げるので、CI からはそれを呼ぶだけにした（手元と CI で同じ流れ）。GitHub の Ubuntu には Docker と psql が最初から入っているので、入れる手順は要らない（2026-12-14、#114 の CI で確認：88項目が全部動いた。わざと1つ壊すと ❌ になり、戻すと ✅ になった） |
| SQL のテストは毎回動かす（マイグレーションを変えたときだけに絞らない） | 手元で約2秒と短い。絞ると設定が増え、絞り方を間違えたときに気づけない |

**CI とデプロイの関係（混同しやすいので注意）**
| | CI（GitHub Actions） | デプロイ（Cloudflare Pages） |
|---|---|---|
| 役割 | 壊れていないかを**確かめるだけ**（どこにも公開しない） | 画面を**公開する** |
| develop に push | lint・テスト・ビルド・型チェック | プレビュー環境（develop.recipe-dph.pages.dev）に反映 |
| main に push | （PR の時点で実行済み） | 本番（recipe-dph.pages.dev）に反映 |

- **2つはつながっていない。CI が ❌ でも Cloudflare は公開する。** なので、main にマージする前に PR の画面で CI が ✅ か必ず見る
- ~~**画面は本番とプレビューで分かれているが、Supabase（DB・Edge Function）は1つだけ**（[database.md](database.md)「Supabase の構築」：プロジェクトは1つ）。DB につないだ後は、プレビューで試した操作も本物のデータに入る。Edge Function はデプロイした時点で本番にも効く。DB への差し替え（#18〜）のときに、テストデータの扱いを決める~~ → 2026-12-13 から、**プレビューは本番とは別の Supabase（ステージング）につながる**（下の「ステージング環境」。#77）

**料金（2026-12-12 公式で確認、#70）：** **public リポジトリで、標準のランナー（`ubuntu-latest`）を使う分は無料**（[GitHub Actions の料金](https://docs.github.com/en/billing/concepts/product-billing/github-actions)：「The use of standard GitHub-hosted runners is free: In public repositories」）。上限の分数は書かれていない。有料になるのは大きいランナー（larger runners）を使ったときだけなので、使わない。1回あたり1分弱（フロント約20〜30秒、Edge Function 約10秒）

~~**無料枠（2026-10-23 公式で確認）：** private リポジトリは月 **2,000分**。使い切っても、支払い方法が登録されていなければ止まるだけで課金されない。~~ → private だった頃の記述。今は public（参考：private の無料プランの枠は、2026-12-12 時点では「月 12ドル分」とお金で表されている。Linux で約2,000分）

**使った部品の版：** `actions/checkout@v7`、`actions/setup-node@v7`、`denoland/setup-deno@v2`（Deno 2.x）

**手元で Edge Function の型チェックをしたいとき（Deno を入れずに Docker で）：**
```bash
# 一時フォルダにコピーしてから（deno.lock がリポジトリにできないように）
docker run --rm -v "$PWD:/app" -w /app denoland/deno:2.9.8 deno check index.ts
```

**「CI が ✅ にならないとマージできない」設定（2026-12-12、#70）：** public なので使える。main にはすでにルールセットがあり、PR が必須・削除と force push が禁止になっている。**CI を必須にするかは、まだ決めていない**（今は「✅ を見てからマージする」運用で守っている）。develop には設定がない

~~**未確認：** private リポジトリの無料プランで「CI が ✅ にならないとマージできない」設定（ブランチ保護）が使えるか。使えなくても、PR に結果が出るだけで十分役に立つ~~ → private だった頃の記述

## PR のテンプレート（2026-12-12〜、#104）

ファイル：[.github/pull_request_template.md](../../.github/pull_request_template.md)。GitHub の画面で PR を作ると、本文に自動で入る

| 判断 | 理由 |
|---|---|
| 入れた | PR の前に確かめることを Claude が覚えて書いていたので、リポジトリ側に残す。川名さんが自分で PR を出すときにも、確かめ忘れを防ぐ。現場でもよく使われる |
| チェックリストは、CI が見ないことだけ（3つ） | ローカルで画面を見た（ルール3）、記録を直した（ルール7）、本番の DB・Edge Function の変更の有無（リリースのときに拾い忘れない）。テスト・型チェック・lint は CI が ✅／❌ を出すので入れない（チェックを付けるだけの形だけの項目になりやすい） |
| 当てはまらないときも「なし」にチェックを付ける | 見忘れたのか、見たうえでなしなのかを区別するため |
| リリースの PR（develop → main）には使わない | 中身が違う。手順は下の「リリースの手順」にある。テンプレートを1つにしておけば、PR を作るたびに自動で入る |
| Issue のテンプレート・返信の定型文は作らない | Issue はほとんど Claude が CLAUDE.md に沿って書いていて、二重持ちになる。川名さんが自分で Issue を書く場面が増えたら考える |

- **テンプレートが効くのは、main（デフォルトのブランチ）に入ってから。** develop に入れただけでは出ない（2026-12-12、GitHub のドキュメントで確認）。v1.4.2 のリリースの後に、画面で PR を作って確かめる
- **Claude が `gh pr create` で PR を出すときは、テンプレートは自動では入らない。** Claude も同じ形で書く
- **スクリーンショットは、川名さんがブラウザで貼る。** GitHub の API には PR に画像を上げる仕組みがない。Claude が画面を撮れるようにするかは、#41（Playwright）のときに考える（ログインまで自動で操作できる道具が要るため）

## フロントのテスト（Vitest・React Testing Library）（2026-12-08〜、#37・#40）

**実行：** `npm test`（1回だけ）／`npm run test:watch`（保存するたびに動く）。VS Code の Vitest 拡張機能からも動かせる

**いつ動かすか：** PR を出すと CI が動かす。**✅ になってからマージする**ので、リリースの前に必ず1回は通る

**テストすること・しないこと**

| | 対象 | 理由 |
|---|---|---|
| する | 計算や判断がある関数（日付、エラーの文言、レシピの変換の並べ替え・null の扱い） | 間違えても型チェックでは見つからない |
| する | 画面の部品・画面の出し分け（LoadError、TagSelector、レシピ一覧のボタン）。#40〜 | 人が iPhone で目で見ていた確認を、自動で毎回やる |
| する | 直した不具合（同じ不具合を見つけるテストを、直すときに一緒に足す） | 同じ不具合をもう一度出さない |
| しない | 列の名前を変えるだけの変換（`api/todo.ts`・`api/shopping.ts`・`api/history.ts`） | 型チェックでほとんど見つかる |
| 別の Issue | ブラウザで通しの操作（#41） | 道具が違うので分ける |
| 対象外 | Edge Function | Deno で動くので、Vitest とは別の仕組みになる |

| 判断 | 理由 |
|---|---|
| Vitest にした | Vite の設定をそのまま使えて、TypeScript もそのまま動く |
| テストは `src/test/` に1つにまとめる | 最初は元のファイルの隣に置いたが、まとまっている方が見やすいので移した（川名さんの判断）。`src` の外に置くと型チェックの対象から外れる。増えて見づらくなったら、サブフォルダに分ける |
| テスト名は日本語、テストデータはテストの中に書く | 失敗したときに何が壊れたかすぐ分かる。データが小さいので、別のファイルにしない |
| `TZ=Asia/Tokyo` を付けて動かす | CI は UTC で動くので、付けないと手元と CI で日付の結果が変わることがある |
| `toRecipe` を `api/recipes.ts` から別のファイルに出した | `recipes.ts` を読み込むと Supabase の接続も動き、環境変数がない CI ではエラーになる |
| `it` の上に「番号．何を入れると、どうなるか」のコメントを付ける | どのテストが何を確かめているかを、順番と一緒に一目で分かるようにする（川名さんの希望、#40）。番号はファイルごとに 1 から通し。テストを途中に足したり消したりしたら、後ろの番号も振り直す（レビューで見る） |

- Vitest は型を確かめない。型は `npx tsc -b`（CI ではビルドの中）で見る

### 画面のテスト（#40）

**道具：** React Testing Library（部品を画面に出して探す）、user-event（タップや入力をまねる）、jest-dom（`toBeInTheDocument` などの確かめ方）、jsdom（ブラウザの代わり）。設定は `vite.config.ts` の `test`、全テストの前に読むのは `src/test/setup.ts`

**DB を使う画面は、`api/` を偽物にする（モック）**

画面 → `hooks/`（TanStack Query）→ `api/`（Supabase とのやり取り）→ `supabaseClient.ts` と層が分かれているので、`api/` だけを差し替える。

```tsx
vi.mock('../api/settings');                              // このファイルの間だけ、api/settings.ts の関数を全部偽物にする
vi.mocked(fetchSecretMode).mockResolvedValue(true);      // 「呼ばれたら true を返す」と決める
renderWithProviders(<RecipeList />);                     // アプリと同じ仕組みで包んで出す（src/test/helpers.tsx）
expect(await screen.findByRole('button', { name: '🙋 食べたい！' })).toBeInTheDocument();
```

| 案 | どこで差し替えるか | 判断 |
|---|---|---|
| A | `hooks/` | 選ばなかった。TanStack Query を通らないので、「読み込み中 → 表示」の流れが本物と違う |
| **B** | **`api/`（`vi.mock`）** | **選んだ。** hooks と TanStack Query は本物のまま動く。道具が増えない。C# で Repository を Moq で差し替えるのと同じ考え方 |
| C | 通信（MSW） | 選ばなかった。道具が増え、Supabase が返す JSON の形を手で書く手間が大きい |

- **安全装置：** `setup.ts` で `supabaseClient.ts` を全テストで中身のない偽物にしている。テストから本番の DB に触ることはない（CI に接続先の環境変数がなくてもエラーにならない）
- **道具箱（`src/test/helpers.tsx`）：** `renderWithProviders`（トースト・TanStack Query・ログイン情報・ルーターで包む。包む順番は `App.tsx` と同じ。キャッシュはテストごとに新しく、失敗してもやり直さない）、`makeRecipe`（テスト用のレシピを1件作る）、`MY_ID`（ログインしている人の id）

**書き方の決まり**

| | 使い分け |
|---|---|
| `getBy…` と `findBy…` | データが少し遅れて届く画面は `await screen.findBy…`（出てくるまで待つ）。すぐ出ているものは `getBy…` |
| `getByRole` と `getByText` | ボタン・入力欄は `getByRole`（役割と名前で探す。見た目のクラスを変えても壊れにくい）。押せないただの文字は `getByText` |
| `user`（user-event）と `fireEvent` | ふだんは `user.click`・`user.type`（人の操作をまねる）。まねできないもの（日本語の変換中の Enter など）だけ `fireEvent` |

**テストが本当に見張っているかを確かめる：** 書いたら一度、本体をわざと壊して（例：`onClick` を消す）落ちることを見る。確かめたら元に戻す

**未確認・気になること：** jsdom を使うようになって、テスト全体の時間が 85ms → 約 0.5 秒になった。今の規模では問題ない

## SQL のテスト（2026-10-24〜）

**実行：** `bash supabase/tests/run.sh`（Docker と psql が必要。本番の Supabase には一切つながない）。**CI でも PR・develop への push のたびに動く**（2026-12-14〜、#39。上の「CI」）

| ファイル | 中身 |
|---|---|
| `00_supabase_stub.sql` | 素の PostgreSQL の中に、**本物の Supabase に近い環境**を作る（anon / authenticated / service_role、`auth.uid()`、postgres の既定の権限 `anon=Dxtm`、テーブルへの自動 GRANT なし）。テスト用の道具（`test.ok`、`test.expect_error`、`test.login` など）もここ |
| `01_recipes.sql` | save_recipe（追加・編集・途中で失敗したら全部取り消し）、お気に入り（夫婦共通）、ひとことメモ、論理削除 |
| `02_todo_and_cooked.sql` | リクエストの重複ルール、「作った！」の日付ルール、履歴があるレシピは消せない |
| `03_shopping_and_notes.sql` | 材料から追加（重複しない・買ったら再追加）、共有メモ（1行固定） |
| `04_privileges.sql` | 未ログインは何もできない、TRUNCATE できない、既定の権限、全テーブル RLS |
| `05_requests_and_settings.sql` | #18：食べたい！、user_settings（自分の行だけ）、set_updated_at の権限 |

- 流れ：Docker で PostgreSQL 17 を起動 → `00_supabase_stub.sql` → `supabase/migrations/` を全部 → `01_` 以降のテスト → 後片付け
- **合わない項目があれば、その場で止まって終了コード 1**（`test.ok` が `FAIL:` を出してエラーにする）。2026-10-24 時点で **58項目**
- 期待するエラーは SQLSTATE で確かめる：`42501`（権限なし・RLS 違反）、`23505`（一意制約）、`23503`（外部キー）、`23514`（check）、`P0001`（関数の raise）

**経緯（反省）：** それまではテスト SQL を Claude の一時フォルダに置いていたが、**日が経って一時フォルダごと消え**、#18 の検証の準備ができなかった。そこでリポジトリに入れ、「目で見て判断」から「自動で合否が出る」形に書き直した。書き直した直後、**わざと失敗するテストを入れても「すべて通りました」と出るバグ**が見つかった（パイプの後ろの `|| true` で psql の終了コードを見失っていた）。テストの仕組み自体も、わざと失敗させて確かめること

**マイグレーションを足したら：** 対応するテストを `supabase/tests/` に足し、`run.sh` が通ってからコミットする

## バージョン（2026-10-24 決定）

- **正は `package.json` の `version`**（3つの数字：`1.0.0`）。`vite.config.ts` が package.json を読み、`define` で `__APP_VERSION__` としてビルドに埋め込む（型は `src/env.d.ts`）。書き換えるのは package.json の1か所だけ
- 設定画面の「このアプリについて」に、**最初の2つの数字だけ**出す（`バージョン 1.0`）
- **上げるのは本番に出すとき（main にマージするとき）だけ**。develop の途中では上げない
  - 機能の追加・直し：1.0 → 1.1 → 1.2 …
  - 大きく変わったとき：2.0
  - **小さい要望・直しを急いで出すとき：3つ目の数字（パッチ版、1.2 → 1.2.1）**（2026-11-14、#63 から）。画面には最初の2つの数字しか出ないので、奥さんから見たバージョンは変わらない（package.json・タグ・Release で区別できる）。**マイルストーンは作らない**（中身が1つ2つで、進み具合を見る必要がないため）
- **リリースのときに、main のそのコミットに Git のタグを付ける**（`v1.0` など）。GitHub でどのコミットがどのバージョンか分かるようにするため
- **1.0 ＝ 奥さんに渡す最初のリリース**（#34）
- **GitHub の Release も作る**（タグにリリースノートを付けたページ）。v1.0 は手で書いた（できること・入ったもの・技術）。次からは「Generate release notes」で、前のタグからの PR の一覧を元に作れる
- **マイルストーン（2026-10-24〜）**：GitHub のマイルストーンを**バージョンごと**に作り（`v1.1` など）、そのリリースに入れる Issue を入れる。マイルストーンの画面で、そのバージョンの進み具合（◯/◯）が見られる。優先度ラベル・親子（sub-issue）とは別の軸で、「**いつ出すか**」を表す
  - `v1.1`：#42（URL 取り込み）・#44（ローカルの開発環境）。当初は #29・#14 の予定だったが、奥さんの「フルページのスクショは大変」から #42 を急ぎ、**できたものから出す**（終わっていないものは次の番号へ送る）形にした（2026-11-03）
  - `v1.2`：#14（写真）・#29（カレンダーから予定を入れる）。#15（縦長のスクショ）は、今の取り込みで足りているため外し、優先度：低にした（2026-11-07）

### リリースの手順（2026-11-03、v1.1 の上げ忘れから）
**Issue ごとの PR を develop にマージするとき**（2026-12-13〜、#77）
- **マイグレーション・Edge Function を変えた PR は、develop にマージする前にステージングへ反映**する（`--project-ref` でステージングを指定。コマンドは [SETUP.md](../SETUP.md)「ステージング環境」の 3.・4. と同じ）→ develop のプレビューで確認
- 入れ忘れると、プレビューの画面が古い DB・Edge Function のままで動かない（本番には影響しない）

**リリースのとき**
1. develop で `npm version 1.x.0 --no-git-tag-version`（package.json と package-lock.json の version を上げる）→ PR → develop にマージ
2. **Edge Function を変えたときは、main にマージする前に本番へ反映**（`npx supabase functions deploy parse-recipe --use-api` → `functions list` で版と verify_jwt を確認）。~~develop のプレビューで確認~~（#77 の前は、プレビューも本番の Supabase を使っていたため。今は上のとおりステージングで確認済み）
3. **マイグレーションがあるときは、main にマージする前に本番へ `db push`**（確認を取ってから）
4. develop → main の PR（本文に Closes #…）→ CI が通ったらマージ
5. 本番の画面で確認（設定画面のバージョンも）
6. main のマージコミットにタグ `v1.x` を付け、GitHub の Release を作る（Generate release notes を元に）
7. [release-log.md](release-log.md) に書く

## ローカルの開発環境（#44、2026-10-27 決定）

**ローカルの開発は、本番の DB につながない。** 手元の Docker で Supabase を動かし（`npx supabase start`）、ダミーデータ（`supabase/seed.sql`）で開発する。

**なぜ**
- それまでローカルのアプリも本番の DB につないでいた。シークレットモードは「画面に出さない」だけなので、リクエスト画面を開発するときに奥さんの予定が見えてしまう
- 開発中のコードやバグで、本番のデータを書き換える危険がある（確認で入れたデータの消し忘れも含む）
- 現場でいう「開発環境と本番環境を分ける」の練習。E2E テスト（#41）が本番に触らずに済む土台にもなる

**決めたこと**

| 項目 | 決めたこと | 理由 |
|---|---|---|
| 接続先の切り替え | `.env.development.local`（Git に入れない）に、ローカルの URL と公開用キーを書く | Vite は `npm run dev` のとき、これを `.env.local` より優先して読む。`npm run build`（本番）は読まないので、本番のビルドは今までどおり `.env.local`／Cloudflare の環境変数を使う。コードは変えずに済む |
| ローカルの URL | `http://<Mac の名前>.local:54321`（127.0.0.1 ではなく Mac の名前） | iPhone から `npm run dev -- --host` で見るとき、127.0.0.1 は iPhone 自身を指してしまう。Mac の名前なら Mac・iPhone の両方からつながる（Kong は 0.0.0.0 で待ち受けている。2026-10-27 に Mac から速度に差がないことを確認） |
| ダミーデータ | テスト用のユーザー2人（夫役 `otto@example.com`・妻役 `tsuma@example.com`、パスワードは `password123`）、レシピ8品＋削除済み1品、リクエスト（昨日・今日・数日後・日付未定・食べたい！）、作ったご飯、買い物リスト、共有メモ | 画面のどの状態も、リセット直後から確かめられるように。日付は「今日（日本時間）」からの相対なので、いつリセットしてもカレンダーに予定が出る。ユーザーはローカル専用なので、パスワードを書いてよい |
| 新規登録 | ローカルも閉じる（`config.toml` の `[auth] enable_signup = false`） | 本番に合わせる。ローカルのユーザーは seed で作る |
| AI 取り込み | `supabase start` で Edge Function もローカルで動く。Gemini のキーは `supabase/functions/.env`（Git に入れない）に置く。**置かなければ AI 取り込みだけ使えない** | 最初は置かずに始める。キーの置き方は README |
| 起動しないもの | `-x logflare,vector`（ログの集計） | メモリの節約。開発には使わない |
| プレビュー（develop.recipe-dph.pages.dev） | ~~**本番の DB のまま**（2026-10-27 川名さん了承）~~ → 2026-12-13 から**ステージング**（下の「ステージング環境」。#77） | ~~今回の範囲外。分けるなら Supabase のプロジェクトを増やすことになるので、無料枠を一次情報で確かめてから別に考える~~ |

**注意**
- `npm run gen:types` は今までどおり本番（`--linked`）のスキーマから型を作る。マイグレーションを足したら、ローカルで確かめてから `db push` → `gen:types` の順は変わらない
- `npx supabase db reset` で、ローカルの DB は**いつでも初期状態（マイグレーション＋seed）に戻せる**。開発中にデータを壊しても気にしなくてよい
- 設定画面のメールアドレスが `@example.com` なら、ローカルにつながっている

## ステージング環境（#77、2026-12-13〜）

**develop のプレビュー（と Issue ごとのブランチのプレビュー）は、本番とは別の Supabase（`recipe-staging`）につなぐ。** 作り方・使い方は [SETUP.md](../SETUP.md)「ステージング環境」。

**なぜ**
- それまでプレビューは本番の DB を使っていた（上の「ローカルの開発環境」の表）。プレビューで試した保存・削除が本物のデータに入り、シークレットモードで隠している奥さんの予定も見えてしまう
- マイグレーション・Edge Function を、本番より先に、本番に近い所（https・iPhone の PWA）で確かめられる
- 現場でいう「ステージング環境」の練習。ローカル → ステージング → 本番の3段になる

**決めたこと**

| 項目 | 決めたこと | 理由 |
|---|---|---|
| 分け方 | Supabase のプロジェクトをもう1つ作る（`recipe-staging`）。本番は `recipe-production` に名前を変えた | 無料プランは、止まっていないプロジェクトを2つまで持てる（2026-12-12 に公式の料金ページで確認。変わることがあるので、増やすときは確かめ直す） |
| リージョン | 本番と同じ Tokyo | 本番と同じ条件で確かめるため（作成の画面の初期値は Auto だったので、直して作った） |
| つなぎ方 | Cloudflare Pages の **Preview** の環境変数（`VITE_SUPABASE_URL`・`VITE_SUPABASE_PUBLISHABLE_KEY`・`VITE_VAPID_PUBLIC_KEY`）をステージングの値にする | コードは変えずに済む。Preview の変数は本番以外のブランチ全部に効く |
| CLI | `supabase link` はしない。ステージングへのコマンドには毎回 `--project-ref` を付ける | link は本番につないだまま（`gen:types` などが本番を前提にしている）。取り違えを防ぐ |
| ユーザー | 夫役 `otto@example.com`・妻役 `tsuma@example.com` をダッシュボードで作る。**強いパスワード**（リポジトリに書かない）。新規登録は閉じる | プレビューの URL は誰でも開けるので、ローカルの `password123` は使わない |
| ダミーデータ | [supabase/staging-seed.sql](../../supabase/staging-seed.sql) を SQL Editor で1回流す（中身はローカルの seed.sql と同じ、ユーザーを作らない） | ユーザーの id はメールアドレスから引く。レシピが入っている DB（本番）では最初の確認で止まる |
| 鍵 | Gemini の鍵は本番と同じ。通知の鍵（VAPID）はステージング用に新しく作った | Gemini は新しく鍵を作らずに済ませた（ステージングで使った分も、同じ鍵の利用として数えられるので使い過ぎに注意）。通知の秘密の鍵は、本番のものをほかの場所に置かないために分けた |
| 止まること | 無料プランは1週間使わないと止まる（Paused）。使う前にダッシュボードで見て、止まっていれば Resume | 止まってもデータは残る（1年以内なら戻せる） |

**つまずいたこと（2026-12-13）**
- staging-seed.sql をダッシュボードの SQL Editor で流すと、**データは全部入ったのに**、最後に `relation "seed_users" does not exist` と出た。最初は一時的な表（`create temp table … on commit drop`）に2人の id を入れていた。SQL Editor の中の動きは確かめられない（commit の後に何かが表を読みに行ったと推測）ので、一時的な表を使わない形に直した。ローカルの DB では、直した後も同じ件数が入ることを確かめた。**SQL Editor で直した後のファイルを流しては確かめていない**（ステージングには入っているので、流し直す必要がない）
- 確認：develop のプレビューに `@example.com` のユーザーでログインでき、レシピがダミーになっていること、保存しても本番の画面が変わらないこと、AI の取り込みが動くことを確かめた
