import type { Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { AuthContext, type AuthState } from '../contexts/authContext';
import { ToastProvider } from '../contexts/ToastProvider';
import type { Recipe } from '../types/recipe';

// テストの中でログインしている人の id
export const MY_ID = 'user-me';

/**
 * 画面を、アプリと同じ仕組み（トースト・TanStack Query・ログイン情報・ルーター）で包んで出す
 * 包む順番は App.tsx と同じ。ログインの仕組み（AuthProvider）は Supabase を使うので、決まった値を渡すだけにする
 */
export const renderWithProviders = (ui: ReactNode) => {
  // テストごとに新しいキャッシュを作る（前のテストのデータが残らないように）
  const queryClient = new QueryClient({
    defaultOptions: {
      // 失敗してもやり直さない（やり直すと、エラーの表示まで時間がかかる）
      queries  : { retry: false },
      mutations: { retry: false },
    },
  });

  const auth: AuthState = {
    // テストで使うのは user.id だけなので、そこだけ入れて Session の型として扱う
    session: { user: { id: MY_ID } } as Session,
    loading: false,
    signIn : async () => null,
    signOut: async () => {},
  };

  return render(
    <ToastProvider>
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>
          <MemoryRouter>{ui}</MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    </ToastProvider>,
  );
};

/** テスト用のレシピを1件作る。変えたいところだけ渡せば、残りは既定の値になる（toRecipe.test.ts の makeRow と同じ考え方） */
export const makeRecipe = (overrides: Partial<Recipe> = {}): Recipe => ({
  id         : 'recipe-1',
  title      : '肉じゃが',
  ingredients: [],
  steps      : [],
  tags       : [],
  isFavorite : false,
  ...overrides,
});
