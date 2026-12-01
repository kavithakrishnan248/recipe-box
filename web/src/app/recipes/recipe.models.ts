// Mirrors the API DTOs (camelCase JSON). Dates arrive as ISO strings.

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
}

export interface RecipeListItem {
  id: number;
  name: string;
  createdAt: string;
}

export interface Ingredient {
  id: number;
  name: string;
  quantity: string;
}

export interface Recipe {
  id: number;
  name: string;
  instructions: string;
  createdAt: string;
  ingredients: Ingredient[];
}

export interface IngredientRequest {
  name: string;
  quantity: string;
}

export interface SaveRecipeRequest {
  name: string;
  instructions: string;
  ingredients: IngredientRequest[];
}

export interface RecipeListQuery {
  search?: string;
  page: number;
  pageSize: number;
}

export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  errors?: Record<string, string[]>;
}
