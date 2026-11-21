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
