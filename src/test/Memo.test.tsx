import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { fetchRecipes } from '../api/recipes';
import { fetchSecretMode } from '../api/settings';
import { fetchSharedNote, fetchShoppingItems } from '../api/shopping';
import { fetchTodoItems } from '../api/todo';
import MemoPage from '../pages/Memo';
import { renderWithProviders } from './helpers';

// DB とやり取りする係（api/）を偽物にする。何を返すかは、テストごとに決める
vi.mock('../api/recipes');
vi.mock('../api/settings');
vi.mock('../api/shopping');
vi.mock('../api/todo');

describe('おつかい画面の共有メモ', () => {
  // 1. シークレットモードがオフのとき、共有メモ（「📝 メモ」の見出し）が出る
  it('シークレットモードがオフの人には、共有メモを出す', async () => {
    // 準備：DB から返ってくることにするデータ
    vi.mocked(fetchRecipes).mockResolvedValue([]);        // レシピは空
    vi.mocked(fetchSecretMode).mockResolvedValue(false);  // シークレットモードはオフ
    vi.mocked(fetchShoppingItems).mockResolvedValue([]);  // 買い物リストは空
    vi.mocked(fetchSharedNote).mockResolvedValue('');     // 共有メモは空
    vi.mocked(fetchTodoItems).mockResolvedValue([]);      // リクエストは空
    renderWithProviders(<MemoPage />);

    // 確かめる：データが届くのを待って、見出しを探す
    expect(await screen.findByRole('heading', { name: '📝 メモ' })).toBeInTheDocument();
  });

  // 2. シークレットモードがオンのとき、共有メモ（「📝 メモ」の見出し）が出ない
  it('シークレットモードがオンの人には、共有メモを出さない', async () => {
    // 準備：DB から返ってくることにするデータ
    vi.mocked(fetchRecipes).mockResolvedValue([]);        // レシピは空
    vi.mocked(fetchSecretMode).mockResolvedValue(true);   // シークレットモードはオン
    vi.mocked(fetchShoppingItems).mockResolvedValue([]);  // 買い物リストは空
    vi.mocked(fetchSharedNote).mockResolvedValue('');     // 共有メモは空
    vi.mocked(fetchTodoItems).mockResolvedValue([]);      // リクエストは空
    renderWithProviders(<MemoPage />);

    // 確かめる：オンの説明文が出るのを待ってから、共有メモの見出しがないことを確かめる
    //   （待たないと、読み込み中で見出しがまだないだけでも通ってしまう）
    expect(await screen.findByText('買い物リスト')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: '📝 メモ' })).not.toBeInTheDocument();
  });
});
