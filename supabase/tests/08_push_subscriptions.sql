-- #12：通知の宛先（push_subscriptions）。自分の宛先だけ読める・足せる・消せる
set role authenticated;

-- 川名さんが iPhone と Mac で通知をオンにする
select test.login('11111111-1111-1111-1111-111111111111');
insert into push_subscriptions (endpoint, p256dh, auth) values ('https://web.push.apple.com/kawana-iphone', 'k1', 'a1');
insert into push_subscriptions (endpoint, p256dh, auth) values ('https://fcm.googleapis.com/kawana-mac', 'k2', 'a2');
select test.ok((select count(*) = 2 and bool_and(user_id = auth.uid()) from push_subscriptions),
  '自分の宛先を足せる（user_id は自動で自分。端末ごとに何件でも）');
select test.expect_error($$insert into push_subscriptions (endpoint, p256dh, auth) values ('https://web.push.apple.com/kawana-iphone', 'k1', 'a1')$$,
  '23505', '同じ端末（endpoint）は2行にならない');
select test.expect_error($$insert into push_subscriptions (endpoint, p256dh, auth) values ('http://example.com/x', 'k', 'a')$$,
  '23514', 'https でない宛先は入れられない');
select test.expect_error($$update push_subscriptions set p256dh = 'x'$$, '42501', '宛先は書き換えられない（GRANT していない）');

-- 奥さんから見る
select test.login('22222222-2222-2222-2222-222222222222');
select test.ok((select count(*) = 0 from push_subscriptions), '相手の宛先は見えない');
delete from push_subscriptions;
reset role;
select test.ok((select count(*) = 2 from push_subscriptions), '奥さんの delete は、川名さんの宛先に効いていない');
set role authenticated;
select test.expect_error($$insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ('11111111-1111-1111-1111-111111111111', 'https://web.push.apple.com/fake', 'k', 'a')$$,
  '42501', '相手の宛先は作れない');
insert into push_subscriptions (endpoint, p256dh, auth) values ('https://web.push.apple.com/wife-iphone', 'k3', 'a3');
select test.ok((select count(*) = 1 from push_subscriptions), '奥さんも自分の宛先なら足せる');

-- 川名さんが Mac の通知をオフにする
select test.login('11111111-1111-1111-1111-111111111111');
delete from push_subscriptions where endpoint = 'https://fcm.googleapis.com/kawana-mac';
select test.ok((select count(*) = 1 from push_subscriptions), 'オフにできる（自分の宛先を消せる）');
reset role;

-- 未ログイン
set role anon;
select test.login(null);
select test.expect_error($$select count(*) from push_subscriptions$$, '42501', '未ログインは宛先を読めない');
reset role;
