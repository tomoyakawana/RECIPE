import type { Recipe } from '../types/recipe';
import type { RecipeRow } from './recipes';

/**
 * DB の1行 → 画面の Recipe 型
 * Supabase につながずにテストできるように、recipes.ts から分けている（#37）
 */
export const toRecipe = (row: RecipeRow): Recipe => ({
  id         : row.id,
  title      : row.title,
  // DB の null は、画面では「値なし（undefined）」として扱う
  cookMinutes: row.cook_minutes ?? undefined,
  servings   : row.servings ?? undefined,
  // 材料・手順は表示順（position）に並べ直す（結合した側の並び順は保証されないため）
  ingredients: [...row.recipe_ingredients]
    .sort((a, b) => a.position - b.position)
    .map(i => ({ name: i.name, amount: i.amount })),
  steps      : [...row.recipe_steps]
    .sort((a, b) => a.position - b.position)
    .map(s => s.body),
  tags       : row.tags,
  isFavorite : row.is_favorite,
  sourceUrl  : row.source_url ?? undefined,
  note       : row.note ?? undefined,
  imagePath  : row.image_path ?? undefined,
});
