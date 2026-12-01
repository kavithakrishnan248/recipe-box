import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'Recipes',
    loadComponent: () =>
      import('./recipes/recipe-list/recipe-list.component').then((m) => m.RecipeListComponent),
  },
  { path: '**', redirectTo: '' },
];
