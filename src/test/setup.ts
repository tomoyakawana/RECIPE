import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// テストごとに、画面に出した部品を片付ける（前のテストの表示が残らないように）
afterEach(() => {
  cleanup();
});
