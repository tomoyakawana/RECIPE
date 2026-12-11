import { describe, expect, it } from 'vitest';
import type { RecipeRow } from '../api/recipes';
import { toRecipe } from '../api/toRecipe';

// テスト用の1行を作る。変えたい列だけ渡せば、残りは既定の値になる
const makeRow = (overrides: Partial<RecipeRow> = {}): RecipeRow => ({
  id                : 'recipe-1',
  title             : '肉じゃが',
  cook_minutes      : 30,
  servings          : 2,
  tags              : ['和食'],
  is_favorite       : true,
  source_url        : 'https://example.com',
  note              : '玉ねぎ多め',
  image_path        : 'recipe-1/large.jpg',
  recipe_ingredients: [],
  recipe_steps      : [],
  ...overrides,
});

describe('toRecipe', () => {
  // 1. 材料を position 2→1 の順で渡すと、1→2 の順に並べ直される
  it('材料は position の順に並べ直す', () => {
    const row = makeRow({
      recipe_ingredients: [
        { position: 2, name: 'じゃがいも', amount: '3個' },
        { position: 1, name: '牛肉', amount: '200g' },
      ],
    });
    expect(toRecipe(row).ingredients).toEqual([
      { name: '牛肉', amount: '200g' },
      { name: 'じゃがいも', amount: '3個' },
    ]);
  });

  // 2. 手順を position 2→1 の順で渡すと、1→2 の順に並べ直される
  it('手順も position の順に並べ直す', () => {
    const row = makeRow({
      recipe_steps: [
        { position: 2, body: '煮る' },
        { position: 1, body: '切る' },
      ],
    });
    expect(toRecipe(row).steps).toEqual(['切る', '煮る']);
  });

  // 3. 調理時間・人数・参考 URL・メモ・写真が null の行を渡すと、どれも undefined になる
  it('DB の null は undefined にする', () => {
    const recipe = toRecipe(makeRow({
      cook_minutes: null,
      servings    : null,
      source_url  : null,
      note        : null,
      image_path  : null,
    }));
    expect(recipe.cookMinutes).toBeUndefined();
    expect(recipe.servings).toBeUndefined();
    expect(recipe.sourceUrl).toBeUndefined();
    expect(recipe.note).toBeUndefined();
    expect(recipe.imagePath).toBeUndefined();
  });

  // 4. 既定の行（makeRow）を渡すと、cook_minutes → cookMinutes のように画面の名前で値が入る
  it('DB の列の名前を、画面の名前に変える', () => {
    const recipe = toRecipe(makeRow());
    expect(recipe.cookMinutes).toBe(30);
    expect(recipe.isFavorite).toBe(true);
    expect(recipe.sourceUrl).toBe('https://example.com');
    expect(recipe.imagePath).toBe('recipe-1/large.jpg');
  });
});
