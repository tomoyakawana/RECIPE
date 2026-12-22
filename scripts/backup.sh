#!/usr/bin/env bash
# =========================================================
# #17 本番のデータを書き出す（バックアップ）
#   Supabase の無料プランには自動のバックアップがないので、自分で書き出す
#   方針・戻し方は docs/decisions/backup.md
#
# 使い方：
#   scripts/backup.sh <保存先> [<コピー先> ...]
#   scripts/backup.sh --local <保存先>   … ローカルの Supabase から書き出す（試すとき）
#
#   保存先の下に「日付_時刻」のフォルダ（例：2026-12-21_210000）を作り、次の2つを入れる
#     data.sql        … DB の中身（レシピ・予定・買い物・メモ・ログインユーザー）
#     recipe-images/  … 料理の写真（DB のバックアップには入らないので、別にコピーする）
#   コピー先を書くと、同じものをそこにも置く（Mac が壊れても残るように、iCloud Drive など）
#   どこも、新しい方から KEEP 回分だけ残し、古いものは消す
#
# 注意：
#   data.sql には、メールアドレスとパスワードのハッシュが入る
#   このリポジトリは公開なので、リポジトリの中には保存させない
# =========================================================
set -euo pipefail

# 何回分残すか（週1回なら約2か月）
KEEP=8

# リポジトリの一番上で動かす（--linked の向き先を supabase/.temp から読むため）
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd -P)"
cd "$REPO_DIR"

# ---------------------------------------------------------
# 失敗したら、Mac の通知で知らせる
#   自動で動かしていると、止まっていても気づけないので
#   「失敗したとき（ERR）」ではなく「終わったとき（EXIT）」に、終了コードを見て判断する
#   Mac の /bin/bash（3.2）は、for の中のパイプが失敗すると ERR を飛ばして終わることがあるため（#17 で実際に起きた）
# ---------------------------------------------------------
WORK_DIR=""
on_exit() {
  local status=$?
  if [[ $status -eq 0 ]]; then
    return
  fi
  echo "バックアップに失敗しました（終了コード ${status}）" >&2
  # 途中まで書き出したフォルダは、消しておく（中途半端なものを残さない）
  if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
    rm -rf "$WORK_DIR"
  fi
  osascript -e 'display notification "ログを確認してください" with title "レシピアプリのバックアップに失敗しました"' || true
}
trap on_exit EXIT

# ---------------------------------------------------------
# 引数を読む
# ---------------------------------------------------------
TARGET="--linked"
if [[ "${1:-}" == "--local" ]]; then
  TARGET="--local"
  shift
fi

if [[ $# -lt 1 ]]; then
  echo "使い方：scripts/backup.sh [--local] <保存先> [<コピー先> ...]" >&2
  exit 1
fi

# 保存先を、フォルダを作ったうえで絶対パスに直す
DESTS=()
for dest in "$@"; do
  mkdir -p "$dest"
  abs="$(cd "$dest" && pwd -P)"
  # リポジトリの中は断る（公開リポジトリに、個人のデータを置かないため）
  if [[ "$abs" == "$REPO_DIR" || "$abs" == "$REPO_DIR"/* ]]; then
    echo "リポジトリの中には保存できません：$abs" >&2
    # いま作ったばかりの空のフォルダなら、片付ける（中身があれば消さない）
    rmdir "$abs" 2>/dev/null || true
    exit 1
  fi
  DESTS+=("$abs")
done

# ---------------------------------------------------------
# Docker を起動して待つ（db dump は、Docker の中で pg_dump を動かすので）
# ---------------------------------------------------------
if ! docker info >/dev/null 2>&1; then
  echo "Docker を起動しています..."
  open -a Docker
  for _ in $(seq 1 60); do
    docker info >/dev/null 2>&1 && break
    sleep 5
  done
  # 5分待っても起動しなければ、失敗にする
  docker info >/dev/null 2>&1
fi

# ---------------------------------------------------------
# 書き出す
#   いったん「.partial」付きの名前で作り、最後まで成功したら名前を変える
#   （古いものを消すときに、失敗した回を「1回分」と数えないように）
# ---------------------------------------------------------
STAMP="$(date +%Y-%m-%d_%H%M%S)"
WORK_DIR="${DESTS[0]}/${STAMP}.partial"
mkdir -p "$WORK_DIR/recipe-images"

echo "DB を書き出しています（${TARGET}）..."
# -x：書き出さないテーブル
#   storage.buckets_vectors / storage.vector_indexes … 戻すときに権限エラーになる（Supabase の公式の手順のとおり）
#   storage.buckets … マイグレーションが作るので、戻すときに重複する
#   storage.objects … 写真を上げ直すと作られるので、戻すときに重複する
npx supabase db dump "$TARGET" --data-only --use-copy \
  -x storage.buckets_vectors -x storage.vector_indexes \
  -x storage.buckets -x storage.objects \
  -f "$WORK_DIR/data.sql"

echo "写真をコピーしています..."
# storage cp は、まだ試験中の機能なので --experimental が要る
npx supabase storage cp -r ss:///recipe-images "$WORK_DIR" "$TARGET" --experimental

# ---------------------------------------------------------
# 中身の件数を数える（0件のまま気づかない、を防ぐ）
#   data.sql の「COPY テーブル名 ... FROM stdin;」から「\.」までが、そのテーブルの行
# ---------------------------------------------------------
{
  echo "書き出した日時：$(date '+%Y-%m-%d %H:%M')（${TARGET}）"
  echo ""
  echo "[DB の行数]"
  #   数えるのは、アプリのテーブル（public）と、ログインユーザー（auth.users）だけ
  awk '
    /^COPY "public"\./ || /^COPY "auth"\."users" / { table = $2; rows = 0; inside = 1; next }
    /^\\\.$/ { if (inside) printf "  %-35s %d\n", table, rows; inside = 0; next }
    inside { rows++ }
  ' "$WORK_DIR/data.sql"
  echo ""
  echo "[写真の枚数]"
  echo "  $(find "$WORK_DIR/recipe-images" -type f -name '*.jpg' | wc -l | tr -d ' ') 枚"
} > "$WORK_DIR/summary.txt"

# 成功したので、正式な名前にする
FINAL_DIR="${DESTS[0]}/${STAMP}"
mv "$WORK_DIR" "$FINAL_DIR"
WORK_DIR=""

# コピー先にも置く
for dest in "${DESTS[@]:1}"; do
  echo "コピーしています：$dest"
  cp -R "$FINAL_DIR" "$dest/"
done

# ---------------------------------------------------------
# 古いものを消す（成功したときだけ、ここまで来る）
#   消すのは「日付_時刻」の名前のフォルダだけ。ほかのファイルには触らない
#   どれを消すかは、1つ目の保存先（Mac）の一覧で決め、コピー先からも同じ名前のものを消す
#   自動で動かすと、macOS が iCloud Drive の中の一覧を見るのを断るため（書き込みと、名前を指定して消すのはできる）
# ---------------------------------------------------------
OLD_NAMES=()
while IFS= read -r old; do
  OLD_NAMES+=("$(basename "$old")")
done < <(
  find "${DESTS[0]}" -mindepth 1 -maxdepth 1 -type d -name '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]_[0-9][0-9][0-9][0-9][0-9][0-9]' \
    | sort -r | tail -n +"$((KEEP + 1))"
)

# ${配列[@]+…} は、配列が空でも「未定義」のエラーにしないための書き方（bash 3.2 と set -u の組み合わせ対策）
for name in ${OLD_NAMES[@]+"${OLD_NAMES[@]}"}; do
  for dest in "${DESTS[@]}"; do
    if [[ -d "$dest/$name" ]]; then
      echo "古いものを消します：$dest/$name"
      rm -rf "${dest:?}/${name:?}"
    fi
  done
done

echo ""
cat "$FINAL_DIR/summary.txt"
echo ""
echo "完了：$FINAL_DIR"
