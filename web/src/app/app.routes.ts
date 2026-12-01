import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Recipes',
    loadComponent: () =>
      import('./recipes/recipe-list/recipe-list.component').then((m) => m.RecipeListComponent),
  },
  // Must come before 'recipes/:id' so "new" is not read as an id.
  {
    path: 'recipes/new',
    title: 'New recipe',
    loadComponent: () =>
      import('./recipes/recipe-form/recipe-form.component').then((m) => m.RecipeFormComponent),
  },
  {
    path: 'recipes/:id',
    title: 'Recipe',
    loadComponent: () =>
      import('./recipes/recipe-detail/recipe-detail.component').then((m) => m.RecipeDetailComponent),
  },
  {
    path: 'recipes/:id/edit',
    title: 'Edit recipe',
    loadComponent: () =>
      import('./recipes/recipe-form/recipe-form.component').then((m) => m.RecipeFormComponent),
  },
  { path: '**', redirectTo: '' },
];
