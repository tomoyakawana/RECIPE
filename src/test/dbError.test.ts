import { describe, expect, it } from 'vitest';
import { dbErrorMessage } from '../utils/dbError';

// describe：テストをまとめる箱（何のテストか）
describe('dbErrorMessage', () => {
  // 1. 知っているコード（23505・23514・23503・42501・P0001・PGRST301・PGRST303）を渡すと、それぞれの文言になる
  // it.each：同じ確かめ方を、表の行ごとにくり返す（C# の [Theory] + [InlineData]）
  it.each([
    ['23505', 'すでに入っています'],
    ['23514', '入力内容を確認してください'],
    ['23503', 'ほかのデータから使われているため、変更できません'],
    ['42501', '権限がありません。ログインし直してください'],
    ['P0001', '見つかりませんでした。ほかの人が先に変更したかもしれません'],
    ['PGRST301', 'ログインの期限が切れました。ログインし直してください'],
    ['PGRST303', 'ログインの期限が切れました。ログインし直してください'],
  ])('%s は「%s」', (code, expected) => {
    expect(dbErrorMessage({ code })).toBe(expected);
  });

  // 2. 通信の失敗（Failed to fetch・Load failed）を渡すと、電波の文言になる
  // Chrome は 'Failed to fetch'、iPhone の Safari は 'Load failed' になる
  it.each(['Failed to fetch', 'Load failed'])('通信の失敗（%s）は、電波の文言', message => {
    expect(dbErrorMessage({ message })).toBe('通信できませんでした。電波のよいところでもう一度お試しください');
  });

  // 3. 知らないコード（99999）を渡すと、最後の文言になる
  it('知らないコードは、最後の文言', () => {
    expect(dbErrorMessage({ code: '99999' })).toBe('うまくいきませんでした。時間をおいてもう一度お試しください');
  });

  // 4. undefined を渡しても落ちずに、最後の文言になる
  // エラーが空でも落ちない（dbError.ts の error ?? {} のおかげ）
  it('エラーが undefined でも、最後の文言', () => {
    expect(dbErrorMessage(undefined)).toBe('うまくいきませんでした。時間をおいてもう一度お試しください');
  });
});
