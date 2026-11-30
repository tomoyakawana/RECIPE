/**
 * Service Worker（アプリの裏で動く、小さなプログラム）
 * 画面とは別に動き、ファイルのキャッシュと、通知の受け取り（#12）を受け持つ
 * vite-plugin-pwa の injectManifest：ビルドのときに、キャッシュするファイルの一覧を self.__WB_MANIFEST に入れてくれる
 * 今まで自動で作っていたもの（generateSW）と同じ動きを、ここに自分で書いている
 */
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

// この中の self は、画面の window ではなく、Service Worker そのもの（型を教える）
declare let self: ServiceWorkerGlobalScope;

// 新しい版を配ったら、待たずに切り替える（registerType: 'autoUpdate' に必要）
self.skipWaiting();
clientsClaim();

// 古い版のキャッシュを消し、今の版のファイルをキャッシュする
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// どの URL（/recipes/… など）で開いても index.html を返す（画面の切り替えは React Router がやる）
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// ---- 通知（#12） ----
// 届く通知の中身。Edge Function が JSON で送る
type PushPayload = { title: string; body?: string; url?: string };

// 通知が届いたとき：画面に出す
// waitUntil：出し終わるまで、Service Worker を止めないでもらう（止まると通知が出ないことがある）
self.addEventListener('push', event => {
  const data: PushPayload = event.data?.json() ?? { title: 'なに食べたい？' };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/pwa-192x192.png',
      // 押したときに開く画面を、通知に持たせておく
      data: { url: data.url ?? '/' },
    }),
  );
});

// 通知を押したとき：アプリが開いていれば前に出し、開いていなければ開く
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url: string = event.notification.data?.url ?? '/';
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows[0]) {
      await windows[0].focus();
      // 開いている画面に「この URL へ移って」と伝える（受け取るのは MainLayout）。読み込み直しはしない
      windows[0].postMessage({ type: 'navigate', url });
      return;
    }

    await self.clients.openWindow(url);
  })());
});
