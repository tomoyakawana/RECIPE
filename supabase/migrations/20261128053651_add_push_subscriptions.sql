-- =========================================================
-- 通知（Web Push、#12）：端末ごとの通知の宛先
-- 設定画面の「この端末に通知する」をオンにすると1行でき、オフにすると消える
-- 1人が複数の端末（iPhone と Mac など）を持てる。1つの端末（endpoint）は1人のもの
-- 理由：docs/decisions/notifications.md
-- =========================================================
create table public.push_subscriptions (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  -- 通知サービスの宛先の URL（端末・ブラウザごとに1つ）
  endpoint   text        not null unique check (endpoint like 'https://%'),
  -- 通知の中身を暗号化するための、端末側の鍵
  p256dh     text        not null,
  auth       text        not null,
  created_at timestamptz not null default now()
);

comment on table public.push_subscriptions is '通知の宛先（端末ごと。オンにした端末だけ行がある）';

-- 相手の宛先を引くとき（user_id で絞る）に使う
create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);


-- ---------------------------------------------------------
-- 権限（GRANT）：anon には付けない
-- ---------------------------------------------------------
-- オン＝足す、オフ＝消す、なので update は要らない
grant select, insert, delete on public.push_subscriptions to authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;


-- ---------------------------------------------------------
-- RLS：自分の宛先だけ（相手の宛先は、Edge Function が service_role で読む）
-- ---------------------------------------------------------
alter table public.push_subscriptions enable row level security;

create policy "自分の宛先だけ読める" on public.push_subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

create policy "自分の宛先だけ足せる" on public.push_subscriptions
  for insert to authenticated with check (user_id = (select auth.uid()));

create policy "自分の宛先だけ消せる" on public.push_subscriptions
  for delete to authenticated using (user_id = (select auth.uid()));
