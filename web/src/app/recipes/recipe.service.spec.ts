import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { RecipeService } from './recipe.service';

describe('RecipeService', () => {
  const url = `${environment.apiBaseUrl}/recipes`;
  let service: RecipeService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(RecipeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with page and pageSize, and leaves out a blank search', () => {
    service.list({ search: '   ', page: 2, pageSize: 20 }).subscribe();

    const req = http.expectOne((r) => r.url === url);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('page')).toBe('2');
    expect(req.request.params.get('pageSize')).toBe('20');
    expect(req.request.params.has('search')).toBe(false);
    req.flush({ items: [], page: 2, pageSize: 20, totalCount: 0 });
  });

  it('sends a trimmed search', () => {
    service.list({ search: '  pie ', page: 1, pageSize: 20 }).subscribe();

    const req = http.expectOne((r) => r.url === url);
    expect(req.request.params.get('search')).toBe('pie');
    req.flush({ items: [], page: 1, pageSize: 20, totalCount: 0 });
  });

  it('returns the paged result', () => {
    const body = {
      items: [{ id: 1, name: 'Pancakes', createdAt: '2026-11-30T10:00:00+00:00' }],
      page: 1,
      pageSize: 20,
      totalCount: 1,
    };
    let result: unknown;
    service.list({ page: 1, pageSize: 20 }).subscribe((r) => (result = r));

    http.expectOne((r) => r.url === url).flush(body);
    expect(result).toEqual(body);
  });

  it('uses the right verbs and URLs for get, create, update and delete', () => {
    const body = { name: 'Toast', instructions: 'Toast it.', ingredients: [] };
    service.get(5).subscribe();
    service.create(body).subscribe();
    service.update(5, body).subscribe();
    service.delete(5).subscribe();

    http.expectOne({ method: 'GET', url: `${url}/5` }).flush({});

    const post = http.expectOne({ method: 'POST', url });
    expect(post.request.body).toEqual(body);
    post.flush({});

    const put = http.expectOne({ method: 'PUT', url: `${url}/5` });
    expect(put.request.body).toEqual(body);
    put.flush(null);

    http.expectOne({ method: 'DELETE', url: `${url}/5` }).flush(null);
  });
});
