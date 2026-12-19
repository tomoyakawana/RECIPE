import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// テストでは、本物の Supabase に絶対につながない（本番のデータには触らない）
// supabaseClient.ts を中身のない偽物にしておく。CI には接続先の環境変数がないので、本物を読み込むとエラーにもなる
// 画面のテストで DB のデータが要るときは、テストのファイルで api/ を偽物にする（vi.mock）：docs/decisions/dev-process.md
vi.mock('../utils/supabaseClient', () => ({ supabase: {} }));

// テストごとに、画面に出した部品を片付ける（前のテストの表示が残らないように）
afterEach(() => {
  cleanup();
});
