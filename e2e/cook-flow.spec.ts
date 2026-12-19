import { expect, test } from '@playwright/test';

// 1. ログイン → レシピ追加 → リクエスト → 作った！ → 履歴に出る
test('レシピを追加して、作った！まで進める', async ({ page }) => {
  // ログイン（ローカルのダミーのユーザー）
  await page.goto('/');
  await page.getByLabel('メールアドレス').fill('tsuma@example.com');
  await page.getByLabel('パスワード').fill('password123');
  await page.getByRole('button', { name: 'ログイン' }).click();
  await expect(page.getByRole('heading', { name: '今日なに作る？' })).toBeVisible();

  // レシピを追加（何度流しても重ならないように、料理名に日時の数字を付ける）
  const title = `E2Eテスト ${Date.now()}`;
  await page.getByRole('link', { name: 'レシピを追加' }).click();
  await page.getByPlaceholder('例：豚の生姜焼き').fill(title);
  await page.getByRole('button', { name: '保存する' }).click();

  // 一覧から詳細を開いて、リクエストに入れる
  await page.getByRole('link', { name: title }).click();
  await page.getByRole('button', { name: '＋ リクエストに追加' }).click();
  await expect(page.getByRole('button', { name: '✓ リクエスト済み' })).toBeVisible();

  // リクエストの画面で「作った！」を押すと、リクエストから消える
  await page.getByRole('link', { name: 'リクエスト' }).click();
  const card = page.getByRole('listitem').filter({ hasText: title });
  await card.getByRole('button', { name: '作った！' }).click();
  await expect(card).toHaveCount(0);

  // 作ったご飯の履歴に出る
  await page.getByRole('link', { name: '作ったご飯' }).click();
  await expect(page.getByRole('link', { name: title })).toBeVisible();

  // 片付け：作ったレシピを削除する（確認のダイアログは OK を押す）
  await page.getByRole('link', { name: title }).click();
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'このレシピを削除' }).click();
  await expect(page.getByText('レシピを削除しました')).toBeVisible();
});
