-- ================================================================
-- ステージング用のダミーデータ（#77）
--
-- ステージングの Supabase の SQL Editor で、1回だけ流す（手順：docs/SETUP.md「ステージング環境」）。
-- 中身はローカル用の supabase/seed.sql と同じ。違うのは、ユーザーを作らないことだけ。
--   ステージングの URL は誰でも開けるので、seed.sql の弱いパスワード（password123）のユーザーは作らない。
--   ユーザーは先にダッシュボードで、強いパスワードを付けて作っておく（夫役 otto@example.com・妻役 tsuma@example.com）。
--   ここでは、そのユーザーの id をメールアドレスから引いて使う。
-- seed.sql を直したら、こちらも同じように直す。
-- ================================================================

begin;

-- 本番に流してしまわないための確認：レシピが1件でもあれば止める（ステージングは空の状態から入れる）
do $$
begin
  if exists (select 1 from public.recipes) then
    raise exception 'レシピがすでに入っています。本番ではありませんか？（ステージングの空の DB にだけ流す）';
  end if;
  if (select count(*) from auth.users where email in ('otto@example.com', 'tsuma@example.com')) <> 2 then
    raise exception '先にダッシュボードで otto@example.com と tsuma@example.com を作ってください';
  end if;
end $$;

-- 2人の id は、使うところで毎回メールアドレスから引く
--   一時的な表（create temp table … on commit drop）にまとめると、ダッシュボードの SQL Editor では、
--   データは全部入ったのに最後に「relation "seed_users" does not exist」と出た（2026-12-13）。
--   SQL Editor の中の動きは確かめられないので、一時的な表を使わない形にしている。

-- ────────────────────────────────────────────────
-- レシピ（材料・作り方つき）
-- id を固定して、下のリクエストや履歴から参照する
-- ────────────────────────────────────────────────
insert into public.recipes (id, title, cook_minutes, servings, tags, is_favorite, source_url, note, created_by, deleted_at) values
  ('a0000000-0000-0000-0000-000000000001', '肉じゃが',             40, 3, '{和食,牛肉}',     true,  null,                               '煮込む前に一度冷ますと味がしみる', (select id from auth.users where email = 'otto@example.com'), null),
  ('a0000000-0000-0000-0000-000000000002', '鮭のホイル焼き',       25, 2, '{和食,魚}',       false, null,                               null,                               (select id from auth.users where email = 'tsuma@example.com'), null),
  ('a0000000-0000-0000-0000-000000000003', 'カルボナーラ',         20, 2, '{パスタ,洋食}',   true,  'https://example.com/carbonara',    null,                               (select id from auth.users where email = 'tsuma@example.com'), null),
  ('a0000000-0000-0000-0000-000000000004', '麻婆豆腐',             20, 2, '{中華,豚肉}',     false, null,                               '辛さは豆板醤で調整',               (select id from auth.users where email = 'otto@example.com'), null),
  ('a0000000-0000-0000-0000-000000000005', 'ミネストローネ',       35, 4, '{スープ,洋食}',   false, null,                               null,                               (select id from auth.users where email = 'tsuma@example.com'), null),
  ('a0000000-0000-0000-0000-000000000006', '親子丼',               15, 2, '{和食,鶏肉}',     false, null,                               null,                               (select id from auth.users where email = 'otto@example.com'), null),
  ('a0000000-0000-0000-0000-000000000007', 'オムライス',           25, 2, '{洋食,卵}',       false, null,                               null,                               (select id from auth.users where email = 'tsuma@example.com'), null),
  ('a0000000-0000-0000-0000-000000000008', '回鍋肉',               20, 2, '{中華,豚肉}',     false, null,                               null,                               (select id from auth.users where email = 'otto@example.com'), null),
  -- 削除済み（作ったご飯の履歴にだけ残る）
  ('a0000000-0000-0000-0000-000000000009', 'お試しの焼きそば',     15, 2, '{中華}',          false, null,                               null,                               (select id from auth.users where email = 'otto@example.com'), now());

insert into public.recipe_ingredients (recipe_id, position, name, amount) values
  ('a0000000-0000-0000-0000-000000000001', 0, '牛こま切れ肉', '200g'),
  ('a0000000-0000-0000-0000-000000000001', 1, 'じゃがいも',   '3個'),
  ('a0000000-0000-0000-0000-000000000001', 2, '玉ねぎ',       '1個'),
  ('a0000000-0000-0000-0000-000000000001', 3, 'しょうゆ',     '大さじ3'),
  ('a0000000-0000-0000-0000-000000000002', 0, '生鮭',         '2切れ'),
  ('a0000000-0000-0000-0000-000000000002', 1, 'しめじ',       '1/2パック'),
  ('a0000000-0000-0000-0000-000000000002', 2, 'バター',       '10g'),
  ('a0000000-0000-0000-0000-000000000003', 0, 'スパゲッティ', '200g'),
  ('a0000000-0000-0000-0000-000000000003', 1, 'ベーコン',     '80g'),
  ('a0000000-0000-0000-0000-000000000003', 2, '卵',           '2個'),
  ('a0000000-0000-0000-0000-000000000003', 3, '粉チーズ',     '大さじ4'),
  ('a0000000-0000-0000-0000-000000000004', 0, '豆腐',         '1丁'),
  ('a0000000-0000-0000-0000-000000000004', 1, '豚ひき肉',     '150g'),
  ('a0000000-0000-0000-0000-000000000004', 2, '豆板醤',       '小さじ1'),
  ('a0000000-0000-0000-0000-000000000005', 0, 'トマト缶',     '1缶'),
  ('a0000000-0000-0000-0000-000000000005', 1, 'キャベツ',     '1/4個'),
  ('a0000000-0000-0000-0000-000000000005', 2, 'にんじん',     '1本'),
  ('a0000000-0000-0000-0000-000000000006', 0, '鶏もも肉',     '1枚'),
  ('a0000000-0000-0000-0000-000000000006', 1, '卵',           '3個'),
  ('a0000000-0000-0000-0000-000000000006', 2, '玉ねぎ',       '1/2個'),
  ('a0000000-0000-0000-0000-000000000007', 0, 'ごはん',       '2膳'),
  ('a0000000-0000-0000-0000-000000000007', 1, '卵',           '4個'),
  ('a0000000-0000-0000-0000-000000000007', 2, 'ケチャップ',   '適量'),
  ('a0000000-0000-0000-0000-000000000008', 0, '豚バラ肉',     '200g'),
  ('a0000000-0000-0000-0000-000000000008', 1, 'キャベツ',     '1/4個'),
  ('a0000000-0000-0000-0000-000000000008', 2, '甜麺醤',       '大さじ1'),
  ('a0000000-0000-0000-0000-000000000009', 0, '焼きそば麺',   '2玉');

insert into public.recipe_steps (recipe_id, position, body) values
  ('a0000000-0000-0000-0000-000000000001', 0, '材料を食べやすい大きさに切る'),
  ('a0000000-0000-0000-0000-000000000001', 1, '肉と玉ねぎを炒め、じゃがいもを加える'),
  ('a0000000-0000-0000-0000-000000000001', 2, '調味料と水を入れて、落とし蓋で20分煮る'),
  ('a0000000-0000-0000-0000-000000000002', 0, 'アルミホイルに鮭としめじをのせる'),
  ('a0000000-0000-0000-0000-000000000002', 1, 'バターをのせて包み、トースターで15分焼く'),
  ('a0000000-0000-0000-0000-000000000003', 0, 'スパゲッティを茹でる'),
  ('a0000000-0000-0000-0000-000000000003', 1, 'ベーコンを炒める'),
  ('a0000000-0000-0000-0000-000000000003', 2, '火を止めて、卵と粉チーズを混ぜたものと和える'),
  ('a0000000-0000-0000-0000-000000000004', 0, 'ひき肉と豆板醤を炒める'),
  ('a0000000-0000-0000-0000-000000000004', 1, '豆腐と水を加えて煮て、水溶き片栗粉でとろみをつける'),
  ('a0000000-0000-0000-0000-000000000005', 0, '野菜を角切りにして炒める'),
  ('a0000000-0000-0000-0000-000000000005', 1, 'トマト缶と水を入れて20分煮る'),
  ('a0000000-0000-0000-0000-000000000006', 0, '鶏肉と玉ねぎを、めんつゆで煮る'),
  ('a0000000-0000-0000-0000-000000000006', 1, '溶き卵を回し入れ、ごはんにのせる'),
  ('a0000000-0000-0000-0000-000000000007', 0, 'ケチャップライスを作る'),
  ('a0000000-0000-0000-0000-000000000007', 1, '薄焼き卵で包む'),
  ('a0000000-0000-0000-0000-000000000008', 0, '豚肉を炒め、キャベツを加える'),
  ('a0000000-0000-0000-0000-000000000008', 1, '甜麺醤で味をつける'),
  ('a0000000-0000-0000-0000-000000000009', 0, '麺と野菜を炒める');


-- ────────────────────────────────────────────────
-- リクエスト（今週作るリスト）
-- 日付あり（昨日・今日・数日後）、日付未定、「食べたい！」の印つきを混ぜる
-- ────────────────────────────────────────────────
insert into public.todo_items (recipe_id, planned_on, added_by, requested_by)
select t.recipe_id, (now() at time zone 'Asia/Tokyo')::date + t.days, t.added_by, t.requested_by
  from (values
    -- 昨日の予定（「作った！」を押し忘れている想定）
    ('a0000000-0000-0000-0000-000000000005'::uuid, -1, (select id from auth.users where email = 'tsuma@example.com'), null::uuid),
    -- 今日の予定
    ('a0000000-0000-0000-0000-000000000006'::uuid,  0, (select id from auth.users where email = 'otto@example.com'), null::uuid),
    -- 数日後の予定（妻役の「食べたい！」に日付を入れたもの）
    ('a0000000-0000-0000-0000-000000000004'::uuid,  2, (select id from auth.users where email = 'otto@example.com'), (select id from auth.users where email = 'tsuma@example.com')),
    ('a0000000-0000-0000-0000-000000000002'::uuid,  5, (select id from auth.users where email = 'tsuma@example.com'), null::uuid)
  ) as t (recipe_id, days, added_by, requested_by);

-- 日付未定（planned_on は null）
insert into public.todo_items (recipe_id, planned_on, added_by, requested_by) values
  -- 妻役の「食べたい！」
  ('a0000000-0000-0000-0000-000000000003', null, (select id from auth.users where email = 'tsuma@example.com'), (select id from auth.users where email = 'tsuma@example.com')),
  -- 夫役の「食べたい！」
  ('a0000000-0000-0000-0000-000000000007', null, (select id from auth.users where email = 'otto@example.com'), (select id from auth.users where email = 'otto@example.com')),
  -- 印なし（レシピ画面から追加しただけ）
  ('a0000000-0000-0000-0000-000000000008', null, (select id from auth.users where email = 'otto@example.com'), null);


-- ────────────────────────────────────────────────
-- 作ったご飯（履歴）
-- ────────────────────────────────────────────────
insert into public.cook_logs (recipe_id, cooked_on, cooked_by)
select l.recipe_id, (now() at time zone 'Asia/Tokyo')::date + l.days, l.cooked_by
  from (values
    ('a0000000-0000-0000-0000-000000000001'::uuid,  -3, (select id from auth.users where email = 'otto@example.com')),
    ('a0000000-0000-0000-0000-000000000002'::uuid,  -6, (select id from auth.users where email = 'tsuma@example.com')),
    ('a0000000-0000-0000-0000-000000000003'::uuid, -10, (select id from auth.users where email = 'tsuma@example.com')),
    ('a0000000-0000-0000-0000-000000000009'::uuid, -14, (select id from auth.users where email = 'otto@example.com')),
    ('a0000000-0000-0000-0000-000000000001'::uuid, -20, (select id from auth.users where email = 'otto@example.com')),
    ('a0000000-0000-0000-0000-000000000004'::uuid, -35, (select id from auth.users where email = 'otto@example.com'))
  ) as l (recipe_id, days, cooked_by);


-- ────────────────────────────────────────────────
-- 買い物リスト・共有メモ
-- ────────────────────────────────────────────────
insert into public.shopping_items (name, amount, is_checked, recipe_id, created_by) values
  ('鶏もも肉',   '1枚', false, 'a0000000-0000-0000-0000-000000000006', (select id from auth.users where email = 'otto@example.com')),
  ('卵',         '3個', true,  'a0000000-0000-0000-0000-000000000006', (select id from auth.users where email = 'otto@example.com')),
  ('牛乳',       null,  false, null,                                   (select id from auth.users where email = 'tsuma@example.com')),
  ('トイレットペーパー', null, false, null,                            (select id from auth.users where email = 'tsuma@example.com'));

-- 共有メモは、マイグレーションで空の1行が入っているので書き換える
update public.shared_notes
   set body       = '週末にまとめ買い。お米があと少し',
       updated_by = (select id from auth.users where email = 'tsuma@example.com')
 where id = 1;

commit;
