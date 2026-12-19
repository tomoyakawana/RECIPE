import { defineConfig, devices } from '@playwright/test';
import { loadEnv } from 'vite';

// E2E テスト（#41）の設定。実行：npm run test:e2e（先に npx supabase start）
const PORT = 5173;

// 本番・ステージングに触らないための確認：接続先がこの Mac の Supabase でなければ、テストを始めない
// （.env.development.local がないと、npm run dev は .env.local の接続先を使ってしまうため）
const supabaseUrl = loadEnv('development', process.cwd()).VITE_SUPABASE_URL ?? '';
const host = URL.canParse(supabaseUrl) ? new URL(supabaseUrl).hostname : '';
if (!['localhost', '127.0.0.1'].includes(host) && !host.endsWith('.local')) {
  throw new Error('E2E テストはローカルの Supabase でだけ動かせます。.env.development.local の VITE_SUPABASE_URL を確かめてください');
}

export default defineConfig({
  testDir: './e2e',
  // CI で test.only の消し忘れがあれば失敗にする
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    // 失敗したときだけ、画面の写真と操作の記録を test-results/ に残す
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  // 2人とも iPhone で使うので、iPhone の大きさ・WebKit（Safari と同じ系統）で動かす
  projects: [{ name: 'iPhone', use: { ...devices['iPhone 15'] } }],
  // 開発サーバーが動いていなければ起動する。動いていれば、それを使う
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
