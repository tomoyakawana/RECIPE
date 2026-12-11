import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LoadError from '../components/common/LoadError';

describe('LoadError', () => {
  // 1. 権限なしのエラー（42501）を渡すと、その文言が画面に出る
  it('エラーの理由を出す', () => {
    // 準備：権限がないエラーを渡して、部品を画面に出す
    render(<LoadError error={{ code: '42501' }} onRetry={vi.fn()} />);

    // 確かめる：その文言が画面にある
    expect(screen.getByText('権限がありません。ログインし直してください')).toBeInTheDocument();
  });

  // 2. 「もう一度読み込む」を押すと、onRetry が1回呼ばれる
  it('ボタンを押すと、もう一度読み込む', async () => {
    // 準備：呼ばれたかを記録する偽の関数を作って、部品に渡す
    const onRetry = vi.fn();
    render(<LoadError error={{ code: '42501' }} onRetry={onRetry} />);

    // 操作：人がボタンをタップするのをまねる
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'もう一度読み込む' }));

    // 確かめる：onRetry が1回呼ばれた
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
