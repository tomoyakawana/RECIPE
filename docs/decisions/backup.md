# バックアップ（#17、2026-12-21〜）

[← 目次（HANDOFF.md）](../../HANDOFF.md)

**本番の DB と写真を、Mac の `~/recipe-backup` に週1回、自動で書き出す。** スクリプトは [scripts/backup.sh](../../scripts/backup.sh)、自動実行の設定の見本は [scripts/backup.plist.example](../../scripts/backup.plist.example)。

## 前提（2026-12-20 に公式で確認。変わることがあるので、気になったら一次情報で確かめ直す）
- 自動の毎日のバックアップは **Pro 以上**。無料プランには「Supabase CLI の `db dump` で定期的に書き出し、別の場所に置く」よう案内されている（[Database Backups](https://supabase.com/docs/guides/platform/backups)）
- DB のバックアップには、**Storage の写真の本体は入らない**（同上）。写真は別にコピーする
- プロジェクトを消すと、バックアップも含めて全部消える（同上）

つまり、何もしなければ、本番のデータが消えたときに戻す手段がない。

## 決めたこと
| 決めたこと | 理由 |
|---|---|
| 書き出すのは **DB の中身（`data.sql`）と写真（`recipe-images/`）** | テーブル定義は `supabase/migrations/`、Edge Function は Git にあるので要らない。DB の中身と写真だけが、Git のどこにもない |
| `db dump --data-only --use-copy` で書き出す。`storage.buckets_vectors`・`storage.vector_indexes`・`storage.buckets`・`storage.objects` は外す | 最初の2つは戻すときに権限エラーになる（公式の手順のとおり）。`buckets` はマイグレーションが作り、`objects` は写真を上げ直すと作られるので、入れると重複する |
| 写真は `supabase storage cp -r … --experimental` | CLI 2.121.0 では、`--experimental` がないと動かない（試験中の機能） |
| 書き出した件数（テーブルごとの行数・写真の枚数）を `summary.txt` に残す | 0件のまま気づかない、を防ぐ。戻したあとの確認にも使う |
| いったん `日付_時刻.partial` の名前で作り、最後まで成功したら正式な名前にする | 失敗した回を「1回分」と数えて、正常なものを消さないように |
| **週1回**（日曜 21:00）、**8回分**（約2か月）を残す | 夫婦2人のアプリなので、失っても最大1週間分なら許容できる。1回分は約16MB なので、8回分でも 130MB ほど |
| 保存先は **Mac の中の1か所だけ** | 下の「選ばなかった案」の iCloud Drive を参照。Mac が壊れたときは本番と別の控えがなくなるが、そのとき本番の Supabase まで同時に消えている可能性は低い、と判断した（2026-12-22） |
| 保存先が**リポジトリの中なら止める** | このリポジトリは公開。`data.sql` には、メールアドレスとパスワードのハッシュが入る |
| 自動実行は Mac の **`launchd`** | 毎回同じコマンドを動かすだけなので、AI の判断は要らない。無料で、データも手元から出ない |
| Mac が動いていない週は**飛ばす**（取り戻さない） | ふだん Mac は動いているので。スリープ中なら、次に開いたときに動く。電源が切れていた回は飛ぶ（2026-12-21） |
| 失敗したら **Mac の通知**を出す。`trap … ERR` ではなく `trap … EXIT` で、終了コードを見る | 自動実行だと、止まっていても気づけない。Mac の `/bin/bash`（3.2）は、`for` の中のパイプが失敗すると `ERR` を動かさずに終わることがあり、実際に通知が出なかった（2026-12-22） |
| **本番へ `db push` する前**にも、手で1回取る | 本番の DB を変える直前が、一番戻したくなる可能性が高い |

## 選ばなかった案
| 案 | 選ばなかった理由 |
|---|---|
| Supabase の有料プラン（毎日の自動バックアップ・PITR） | 完全無料が前提 |
| GitHub Actions で自動実行 | このリポジトリは公開なので、データを置けない（コミットも artifact も見られる）。非公開の置き場が別に要り、本番 DB のパスワードも預けることになる。公式の例も「公開リポジトリには置かない」としている |
| クラウドの Claude で自動実行 | 毎回同じコマンドなので、AI の判断は要らない。本番 DB に入る権限を外に預けることにもなる |
| 毎日チェックして、7日以上空いていたら取る（飛んだ回を取り戻す） | ふだん Mac は動いているので、そこまでは要らない。仕組みが増える |
| **iCloud Drive にもコピーする** | `launchd` から動かすと、iCloud Drive の中は**書き込みはできるが、一覧を見ることも、消すこともできなかった**（`Operation not permitted`。ターミナルから動かせばできる）。古いものを消せず、たまり続ける。`bash` にフルディスクアクセスを許可すれば通る見込みだが、自動で動く bash すべてが Mac のどこでも読めるようになるので、やらない。「消せないときは警告だけ出して、手で動かしたときに片付ける」案もあったが、Mac に1つあれば十分として、やめた（2026-12-22） |

## 取り方
**自動（週1回）**：何もしなくてよい。結果は `~/recipe-backup/backup.log` と、各回のフォルダの `summary.txt`。失敗したら Mac の通知が出る。

**手で取る**（本番へ `db push` する前など）：リポジトリの一番上で

```bash
scripts/backup.sh ~/recipe-backup
```

- `--linked` で、リンクしているプロジェクト（本番）から書き出す。向き先は `npx supabase projects list` の `LINKED` で確かめられる
- Docker が止まっていれば、スクリプトが起動して待つ（`db dump` が Docker の中で `pg_dump` を動かすため）
- 試すときは `scripts/backup.sh --local <保存先>` で、ローカルの Supabase から書き出せる

### 自動実行の登録・止め方
```bash
# 登録（最初の1回。YOUR_NAME を自分のユーザー名に置き換える）
cp scripts/backup.plist.example ~/Library/LaunchAgents/local.recipe-app.backup.plist
sed -i '' "s/YOUR_NAME/$(whoami)/g" ~/Library/LaunchAgents/local.recipe-app.backup.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/local.recipe-app.backup.plist

# 状態を見る（state・runs・last exit code）
launchctl print gui/$(id -u)/local.recipe-app.backup | grep -E "state|runs|last exit"

# 今すぐ1回動かす
launchctl kickstart gui/$(id -u)/local.recipe-app.backup

# 止める（登録を外す）。設定を変えたときは、止めてから登録し直す
launchctl bootout gui/$(id -u)/local.recipe-app.backup
```

- `launchd` は `~/.zshrc` を読まないので、`npx` と `docker` の場所を plist の `PATH` に書いてある。Node.js や Docker の入れ場所を変えたら、ここも直す
- 動くのは、手元の `~/recipe-app` で**そのとき開いているブランチ**の `scripts/backup.sh`。スクリプトがないブランチ（#17 より前に切ったもの）にいると、失敗して**通知も出ない**（通知を出すのがスクリプト自身なので）

## 戻し方（2026-12-21 にローカルで試した手順）
本番のバックアップをローカルの Supabase に戻し、**本番のアカウントでログインでき、写真も出る**ことを確かめた。件数は全テーブルで、書き出したときと一致した。

```bash
B=~/recipe-backup/<戻したい回のフォルダ>
DB=postgresql://postgres:postgres@127.0.0.1:54322/postgres   # ローカルの場合

# 1. テーブルだけの空の状態にする（ローカルの今のデータは消える）
npx supabase db reset --no-seed

# 2. マイグレーションが入れる共有メモの1行（id = 1）を消す（そのままだと重複する）
psql "$DB" -c "delete from public.shared_notes;"

# 3. アプリの表と、ログインに要る2つの表だけを取り出す（理由は下）
awk '
  NR<=22 && /^(SET|SELECT pg_catalog.set_config)/ {print; next}
  /^COPY "public"\./ || /^COPY "auth"\."(users|identities)" / {f=1}
  f {print}
  /^\\\.$/ {f=0}
' "$B/data.sql" > restore.sql

# 4. 流し込む（途中で失敗したら全部取り消す）
psql "$DB" --single-transaction --variable ON_ERROR_STOP=1 --file restore.sql

# 5. 通知の登録を空にする（ローカルから本物の iPhone に通知が飛ばないように）
psql "$DB" -c "delete from public.push_subscriptions;"

# 6. 写真を上げ直す（バケットの中は「レシピのID/large.jpg・small.jpg」）
for dir in "$B"/recipe-images/*/; do
  npx supabase storage cp -r "$dir" ss:///recipe-images --local --experimental
done

# 7. 件数を "$B/summary.txt" と見比べる。本番のアカウントでログインし、写真が出るか見る
```

- **`data.sql` をまるごと流し込むと失敗した。** 本番の Supabase の方がローカルより新しく、ログインまわりの内部の表（`auth.custom_oauth_providers`）に、ローカルにない列があった。そこで、`public` の表と `auth.users`・`auth.identities` だけを取り出した。ログインのセッションなどは戻らないが、ログインし直せば済む
- `data.sql` の1行目の `SET session_replication_role = replica;` で、流し込む間は外部キーとトリガーが効かない。表の順番を気にしなくてよい（3. の `awk` は、この行も残す）
- ローカルで試したあとは、`npx supabase storage rm -r ss:///recipe-images --local --experimental` と `npx supabase db reset` で、本番のデータを手元から消す

### 本番が消えたとき（試していない）
新しいプロジェクトを作り、[SETUP.md](../SETUP.md) の「ステージング環境 → 作り方」と同じ順番で作り直してから、上の 2.〜6. を新しいプロジェクトに向けて行う（`$DB` を新しいプロジェクトの接続先に、`--local` を `--project-ref <新しい ref>` に）。新しいプロジェクトは本番と同じくらい新しいので、`data.sql` がまるごと入るかもしれない。

データ以外に、手で設定し直すもの（値はここに書かない）：
- Supabase：新規登録を閉じる（[database.md](database.md)）、Secrets（`GEMINI_API_KEY`・`VAPID_KEYS`。モデルを変えていれば `PARSE_RECIPE_MODEL` なども）、Edge Function のデプロイ（`parse-recipe`・`suggest-menu`・`notify-partner`）
- Cloudflare Pages（本番）：`VITE_SUPABASE_URL`・`VITE_SUPABASE_PUBLISHABLE_KEY`・`VITE_VAPID_PUBLIC_KEY`
- iPhone：通知の登録は戻さないので、2人とも設定画面から通知をオンにし直す

## 確認していないこと
- 本番が消えたときの、新しいプロジェクトへの戻し方（上の「本番が消えたとき」）
- `launchd` の予定の時刻に、自動で最後まで成功するか（2026-12-27 の日曜が初回）
