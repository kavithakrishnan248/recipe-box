import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  PagedResult,
  Recipe,
  RecipeListItem,
  RecipeListQuery,
  SaveRecipeRequest,
} from './recipe.models';

@Injectable({ providedIn: 'root' })
export class RecipeService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/recipes`;

  list(q: RecipeListQuery): Observable<PagedResult<RecipeListItem>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    const search = q.search?.trim();
    if (search) {
      params = params.set('search', search);
    }
    return this.http.get<PagedResult<RecipeListItem>>(this.baseUrl, { params });
  }

  get(id: number): Observable<Recipe> {
    return this.http.get<Recipe>(`${this.baseUrl}/${id}`);
  }

  create(req: SaveRecipeRequest): Observable<Recipe> {
    return this.http.post<Recipe>(this.baseUrl, req);
  }

  update(id: number, req: SaveRecipeRequest): Observable<void> {
    return this.http.put<void>(`${this.baseUrl}/${id}`, req);
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
