import { Observable, catchError, combineLatest, map, of, startWith, switchMap } from 'rxjs';
import { isNotFound, toErrorMessage } from './http-error';
import { Recipe } from './recipe.models';
import { RecipeService } from './recipe.service';

export type RecipeLoadState =
  | { status: 'loading' }
  | { status: 'loaded'; recipe: Recipe }
  | { status: 'notFound' }
  | { status: 'error'; message: string };

/** Route params are strings; anything that isn't a positive integer can't be a recipe id. */
export function parseRecipeId(id: string | undefined): number | null {
  if (!id || !/^\d+$/.test(id)) {
    return null;
  }
  const n = Number(id);
  return n > 0 && Number.isSafeInteger(n) ? n : null;
}

/**
 * Loads a recipe whenever the id changes or reload$ emits. Shared by the detail and edit pages.
 * switchMap cancels a request that is still running when a newer one starts.
 */
export function loadRecipe(
  recipes: RecipeService,
  id$: Observable<string | undefined>,
  reload$: Observable<void>,
): Observable<RecipeLoadState> {
  return combineLatest([id$, reload$.pipe(startWith(undefined))]).pipe(
    switchMap(([raw]) => {
      const id = parseRecipeId(raw);
      if (id === null) {
        return of<RecipeLoadState>({ status: 'notFound' });
      }
      return recipes.get(id).pipe(
        map((recipe): RecipeLoadState => ({ status: 'loaded', recipe })),
        catchError((err: unknown) =>
          of<RecipeLoadState>(
            isNotFound(err) ? { status: 'notFound' } : { status: 'error', message: toErrorMessage(err) },
          ),
        ),
        startWith<RecipeLoadState>({ status: 'loading' }),
      );
    }),
  );
}
