import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import TagSelector from '../components/common/TagSelector';

describe('TagSelector', () => {
  // 1. 「和食」が選ばれた状態で「#時短」を押すと、onChange に ['和食', '時短'] が渡る
  it('選ばれていないタグをタップすると、付ける', async () => {
    // 準備：「和食」だけ選ばれている状態で出す
    const onChange = vi.fn();
    render(<TagSelector selected={['和食']} options={['和食', '時短']} onChange={onChange} />);

    // 操作：選ばれていない「#時短」を押す
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '#時短' }));

    // 確かめる：「和食」と「時短」の2つで呼ばれた
    expect(onChange).toHaveBeenCalledWith(['和食', '時短']);
  });

  // 2. 「和食」が選ばれた状態で「✓ 和食」を押すと、onChange に [] が渡る
  it('選ばれているタグをタップすると、外す', async () => {
    const onChange = vi.fn();
    render(<TagSelector selected={['和食']} options={['和食', '時短']} onChange={onChange} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '✓ 和食' }));

    expect(onChange).toHaveBeenCalledWith([]);
  });

  // 3. 「お弁当」と打って Enter を押すと、onChange に ['お弁当'] が渡る
  it('入力して Enter で追加する', async () => {
    const onChange = vi.fn();
    render(<TagSelector selected={[]} options={[]} onChange={onChange} />);

    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox'), 'お弁当{Enter}');

    expect(onChange).toHaveBeenCalledWith(['お弁当']);
  });

  // 4. 「#作り置き」と打って Enter を押すと、# が取れた ['作り置き'] が渡る
  it('先頭の # を取り除く', async () => {
    const onChange = vi.fn();
    render(<TagSelector selected={[]} options={[]} onChange={onChange} />);

    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox'), '#作り置き{Enter}');

    expect(onChange).toHaveBeenCalledWith(['作り置き']);
  });

  // 5. 文字を打ってから変換中の Enter を送っても、onChange は呼ばれない
  it('日本語の変換中の Enter では追加しない', async () => {
    const onChange = vi.fn();
    render(<TagSelector selected={[]} options={[]} onChange={onChange} />);

    const user = userEvent.setup();
    const input = screen.getByRole('textbox');
    await user.type(input, 'おべんとう');
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });

    expect(onChange).not.toHaveBeenCalled();
  });
});
