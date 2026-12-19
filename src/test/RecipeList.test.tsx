import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fetchRecipes } from '../api/recipes';
import { fetchSecretMode } from '../api/settings';
import { fetchTodoItems } from '../api/todo';
import RecipeList from '../pages/RecipeList';
import { makeRecipe, renderWithProviders } from './helpers';

// DB とやり取りする係（api/）を偽物にする。何を返すかは、テストごとに決める
vi.mock('../api/recipes');
vi.mock('../api/settings');
vi.mock('../api/todo');

describe('レシピ一覧のボタン', () => {
  // 1. シークレットモードがオフ・リクエストは空のとき、「＋ リクエスト」のボタンが出る
  it('シークレットモードがオフの人には「＋ リクエスト」を出す', async () => {
    // 準備：DB から返ってくることにするデータ
    vi.mocked(fetchRecipes).mockResolvedValue([makeRecipe()]);  // レシピは肉じゃが1件
    vi.mocked(fetchSecretMode).mockResolvedValue(false);       // シークレットモードはオフ
    vi.mocked(fetchTodoItems).mockResolvedValue([]);           // リクエストは空
    renderWithProviders(<RecipeList />);

    // 確かめる：データが届くのを待って、ボタンを探す
    expect(await screen.findByRole('button', { name: '＋ リクエスト' })).toBeInTheDocument();
  });

  // 2. シークレットモードがオン・リクエストは空のとき、「🙋 食べたい！」のボタンが出る
  it('シークレットモードがオンの人には「🙋 食べたい！」を出す', async () => {
    // 準備：DB から返ってくることにするデータ
    vi.mocked(fetchRecipes).mockResolvedValue([makeRecipe()]);  // レシピは肉じゃが1件
    vi.mocked(fetchSecretMode).mockResolvedValue(true);        // シークレットモードはオン
    vi.mocked(fetchTodoItems).mockResolvedValue([]);           // リクエストは空
    renderWithProviders(<RecipeList />);

    // 確かめる：データが届くのを待って、ボタンを探す
    expect(await screen.findByRole('button', { name: '🙋 食べたい！' })).toBeInTheDocument();
  });

  // 3. シークレットモードがオフ・肉じゃががリクエストに入っているとき、「✓ リクエスト済み」の文字が出る
  it('リクエストに入っていれば「✓ リクエスト済み」', async () => {
    // 準備：DB から返ってくることにするデータ
    vi.mocked(fetchRecipes).mockResolvedValue([makeRecipe()]);  // レシピは肉じゃが1件
    vi.mocked(fetchSecretMode).mockResolvedValue(false);       // シークレットモードはオフ
    vi.mocked(fetchTodoItems).mockResolvedValue([{ id: 'todo-1', recipeId: 'recipe-1' }]);  // 肉じゃががリクエストに入っている
    renderWithProviders(<RecipeList />);

    // 確かめる：データが届くのを待って、ボタンを探す
    expect(await screen.findByText('✓ リクエスト済み')).toBeInTheDocument();
  });
});
