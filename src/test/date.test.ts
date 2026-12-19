import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, fmtYmd, parseYmd, toYmd, todayYmd } from '../utils/date';

describe('toYmd', () => {
  // 1. 2026年1月5日を渡すと、0を付けた '2026-01-05' になる
  it('1桁の月・日は0を付けて2桁にする', () => {
    // new Date の月は 0 始まり（0 が1月）
    expect(toYmd(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('parseYmd', () => {
  // 2. '2026-10-16' を渡すと、その日の日本時間0時の Date になる
  it('その日の0時（日本時間）になる', () => {
    const d = parseYmd('2026-10-16');
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()]).toEqual([2026, 10, 16, 0]);
  });
});

describe('addDays', () => {
  // 3. 月末・年末・うるう年・うるう年でない年・マイナスの日数（5通り）で、何日後かを計算する
  it.each([
    ['2026-01-31',  1, '2026-02-01'], // 月末をまたぐ
    ['2026-12-31',  1, '2027-01-01'], // 年末をまたぐ
    ['2028-02-28',  1, '2028-02-29'], // うるう年
    ['2026-02-28',  1, '2026-03-01'], // うるう年でない年
    ['2026-03-01', -1, '2026-02-28'], // マイナスは前の日
  ])('%s の %i 日後は %s', (ymd, n, expected) => {
    expect(addDays(ymd, n)).toBe(expected);
  });
});

describe('fmtYmd', () => {
  // 4. '2026-10-16' を渡すと、'10/16（金）' になる
  it('「月/日（曜日）」にする', () => {
    expect(fmtYmd('2026-10-16')).toBe('10/16（金）');
  });
});

describe('todayYmd', () => {
  // 偽の時計を使ったら、テストのあとで本物に戻す（ほかのテストに影響させない）
  afterEach(() => {
    vi.useRealTimers();
  });

  // 5. 時計を UTC の 12/31 15:30（日本時間の 1/1 0:30）にすると、今日は '2027-01-01' になる
  it('日本時間の0時を過ぎたら、もう次の日', () => {
    vi.useFakeTimers();
    // UTC では 12/31 の 15:30 ＝ 日本時間では 1/1 の 0:30
    vi.setSystemTime(new Date('2026-12-31T15:30:00Z'));
    expect(todayYmd()).toBe('2027-01-01');
  });
});
