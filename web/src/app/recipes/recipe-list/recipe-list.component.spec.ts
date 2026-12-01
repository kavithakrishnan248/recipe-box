import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subscriber } from 'rxjs';
import { PagedResult, RecipeListItem, RecipeListQuery } from '../recipe.models';
import { RecipeService } from '../recipe.service';
import { PAGE_SIZE, RecipeListComponent, SEARCH_DEBOUNCE_MS } from './recipe-list.component';

/** One call to the stub's list(): lets a test respond, fail, or see whether it was cancelled. */
interface PendingCall {
  query: RecipeListQuery;
  cancelled: boolean;
  respond(result: PagedResult<RecipeListItem>): void;
  fail(error: unknown): void;
}

class StubRecipeService {
  readonly calls: PendingCall[] = [];

  list(query: RecipeListQuery): Observable<PagedResult<RecipeListItem>> {
    return new Observable((subscriber: Subscriber<PagedResult<RecipeListItem>>) => {
      let finished = false;
      const call: PendingCall = {
        query,
        cancelled: false,
        respond: (result) => {
          finished = true;
          subscriber.next(result);
          subscriber.complete();
        },
        fail: (error) => {
          finished = true;
          subscriber.error(error);
        },
      };
      this.calls.push(call);
      // Teardown runs on completion, error, or unsubscribe; only the last one is a cancel.
      return () => {
        if (!finished) {
          call.cancelled = true;
        }
      };
    });
  }

  get last(): PendingCall {
    return this.calls[this.calls.length - 1];
  }
}

function page(items: RecipeListItem[], totalCount = items.length, pageNo = 1): PagedResult<RecipeListItem> {
  return { items, page: pageNo, pageSize: PAGE_SIZE, totalCount };
}

const pancakes: RecipeListItem = { id: 1, name: 'Pancakes', createdAt: '2026-11-30T10:00:00+00:00' };

describe('RecipeListComponent', () => {
  let fixture: ComponentFixture<RecipeListComponent>;
  let stub: StubRecipeService;
  let el: HTMLElement;

  const text = () => el.textContent ?? '';
  const render = () => fixture.detectChanges();

  function type(value: string): void {
    const input = el.querySelector('input') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  beforeEach(() => {
    vi.useFakeTimers();
    stub = new StubRecipeService();
    TestBed.configureTestingModule({
      imports: [RecipeListComponent],
      providers: [provideRouter([]), { provide: RecipeService, useValue: stub }],
    });
    fixture = TestBed.createComponent(RecipeListComponent);
    el = fixture.nativeElement as HTMLElement;
    render();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('loads page 1 straight away and shows a loading indicator', () => {
    expect(stub.calls.length).toBe(1);
    expect(stub.last.query).toEqual({ search: '', page: 1, pageSize: PAGE_SIZE });
    expect(text()).toContain('Loading…');

    stub.last.respond(page([pancakes]));
    render();
    expect(text()).toContain('Pancakes');
    expect(text()).not.toContain('Loading…');
  });

  it('links each name to its detail page and offers New recipe', () => {
    stub.last.respond(page([pancakes]));
    render();

    const link = el.querySelector<HTMLAnchorElement>('.list a.name');
    expect(link?.textContent).toContain('Pancakes');
    expect(link?.getAttribute('href')).toBe('/recipes/1');

    const newRecipe = Array.from(el.querySelectorAll('a')).find((a) => a.textContent?.includes('New recipe'));
    expect(newRecipe?.getAttribute('href')).toBe('/recipes/new');
  });

  it('debounces typing into a single request', () => {
    stub.last.respond(page([pancakes]));
    render();

    type('p');
    vi.advanceTimersByTime(100);
    type('pa');
    vi.advanceTimersByTime(100);
    type('pancake ');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(stub.calls.length).toBe(1);

    vi.advanceTimersByTime(1);
    expect(stub.calls.length).toBe(2);
    expect(stub.last.query).toEqual({ search: 'pancake', page: 1, pageSize: PAGE_SIZE });
  });

  it('cancels the in-flight request when a new search starts', () => {
    stub.last.respond(page([pancakes]));

    type('pan');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    const first = stub.last;

    type('pie');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);

    expect(first.cancelled).toBe(true);
    expect(stub.last.query.search).toBe('pie');
    expect(stub.last.cancelled).toBe(false);
  });

  it('shows an error and retries the same query', () => {
    stub.last.fail(new HttpErrorResponse({ status: 0 }));
    render();
    expect(text()).toContain("Can't reach the API");

    const retry = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Retry'));
    expect(retry).toBeDefined();
    retry!.click();
    render();

    expect(stub.calls.length).toBe(2);
    expect(stub.last.query).toEqual({ search: '', page: 1, pageSize: PAGE_SIZE });

    stub.last.respond(page([pancakes]));
    render();
    expect(text()).toContain('Pancakes');
    expect(text()).not.toContain("Can't reach the API");
  });

  it('shows the ProblemDetails title for an API error', () => {
    stub.last.fail(
      new HttpErrorResponse({ status: 400, error: { title: 'One or more validation errors occurred.' } }),
    );
    render();
    expect(text()).toContain('One or more validation errors occurred.');
  });

  it('shows "No recipes yet" when there are none', () => {
    stub.last.respond(page([]));
    render();
    expect(text()).toContain('No recipes yet.');
  });

  it('shows "No recipes match" for a search with no results', () => {
    stub.last.respond(page([pancakes]));
    type('zzz');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    stub.last.respond(page([]));
    render();
    expect(text()).toContain('No recipes match "zzz".');
  });

  it('pages forward, keeps the search, and hides the pager on a single page', () => {
    stub.last.respond(page([pancakes], 1));
    render();
    expect(el.querySelector('nav.pager')).toBeNull();

    type('cake');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    stub.last.respond(page([pancakes], 45));
    render();
    expect(text()).toContain('Page 1 of 3');

    const next = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Next'))!;
    next.click();
    render();
    expect(stub.last.query).toEqual({ search: 'cake', page: 2, pageSize: PAGE_SIZE });
  });
});
