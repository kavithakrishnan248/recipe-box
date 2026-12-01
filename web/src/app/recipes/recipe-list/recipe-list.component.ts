import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  Observable,
  Subject,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  merge,
  of,
  scan,
  startWith,
  switchMap,
} from 'rxjs';
import { PagedResult, ProblemDetails, RecipeListItem } from '../recipe.models';
import { RecipeService } from '../recipe.service';

export const PAGE_SIZE = 20;
export const SEARCH_DEBOUNCE_MS = 300;

interface ListQuery {
  search: string;
  page: number;
}

type QueryAction =
  | { kind: 'search'; search: string }
  | { kind: 'page'; page: number }
  | { kind: 'retry' };

type FetchState =
  | { status: 'loading'; query: ListQuery }
  | { status: 'loaded'; query: ListQuery; result: PagedResult<RecipeListItem> }
  | { status: 'error'; query: ListQuery; message: string };

/** The fetch state plus the last successful result, so the list stays visible while the next page loads. */
export type ListViewState = FetchState & { lastResult: PagedResult<RecipeListItem> | null };

const INITIAL_QUERY: ListQuery = { search: '', page: 1 };

@Component({
  selector: 'app-recipe-list',
  imports: [ReactiveFormsModule, DatePipe],
  templateUrl: './recipe-list.component.html',
  styleUrl: './recipe-list.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeListComponent {
  private readonly recipes = inject(RecipeService);

  readonly searchControl = new FormControl('', { nonNullable: true });
  private readonly page$ = new Subject<number>();
  private readonly retry$ = new Subject<void>();

  private readonly query$: Observable<ListQuery> = merge(
    this.searchControl.valueChanges.pipe(
      debounceTime(SEARCH_DEBOUNCE_MS),
      map((s) => s.trim()),
      startWith(INITIAL_QUERY.search), // loads page 1 straight away
      distinctUntilChanged(),
      map((search): QueryAction => ({ kind: 'search', search })),
    ),
    this.page$.pipe(map((page): QueryAction => ({ kind: 'page', page }))),
    this.retry$.pipe(map((): QueryAction => ({ kind: 'retry' }))),
  ).pipe(
    scan((q: ListQuery, a: QueryAction): ListQuery => {
      switch (a.kind) {
        case 'search':
          return { search: a.search, page: 1 };
        case 'page':
          return { ...q, page: a.page };
        case 'retry':
          return { ...q }; // new object, same query: re-runs the request
      }
    }, INITIAL_QUERY),
  );

  readonly state = toSignal(
    this.query$.pipe(
      // switchMap unsubscribes from the previous request, which cancels the stale HTTP call.
      switchMap((query) =>
        this.recipes.list({ search: query.search, page: query.page, pageSize: PAGE_SIZE }).pipe(
          map((result): FetchState => ({ status: 'loaded', query, result })),
          catchError((err: unknown) => of<FetchState>({ status: 'error', query, message: toErrorMessage(err) })),
          startWith<FetchState>({ status: 'loading', query }),
        ),
      ),
      scan(
        (prev: ListViewState, next: FetchState): ListViewState => ({
          ...next,
          lastResult: next.status === 'loaded' ? next.result : prev.lastResult,
        }),
        { status: 'loading', query: INITIAL_QUERY, lastResult: null },
      ),
    ),
    { requireSync: true },
  );

  readonly totalPages = computed(() => {
    const r = this.state().lastResult;
    return r ? Math.max(1, Math.ceil(r.totalCount / r.pageSize)) : 1;
  });

  readonly currentPage = computed(() => this.state().lastResult?.page ?? 1);

  goToPage(page: number): void {
    if (page >= 1 && page <= this.totalPages() && page !== this.currentPage()) {
      this.page$.next(page);
    }
  }

  retry(): void {
    this.retry$.next();
  }
}

export function toErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return "Can't reach the API. Is it running?";
    }
    const problem = err.error as ProblemDetails | null;
    if (problem && typeof problem === 'object') {
      const message = problem.title ?? problem.detail;
      if (message) {
        return message;
      }
    }
  }
  return 'Something went wrong. Please try again.';
}
