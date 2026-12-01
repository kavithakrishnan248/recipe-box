import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { isNotFound, toErrorMessage } from '../http-error';
import { RecipeLoadState, loadRecipe } from '../recipe-load';
import { Recipe } from '../recipe.models';
import { RecipeService } from '../recipe.service';

@Component({
  selector: 'app-recipe-detail',
  imports: [DatePipe, RouterLink],
  templateUrl: './recipe-detail.component.html',
  styleUrl: './recipe-detail.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeDetailComponent {
  private readonly recipes = inject(RecipeService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  /** Bound from the :id route param. */
  readonly id = input<string>();

  private readonly reload$ = new Subject<void>();

  readonly state = toSignal(loadRecipe(this.recipes, toObservable(this.id), this.reload$), {
    initialValue: { status: 'loading' } as RecipeLoadState,
  });

  readonly confirmingDelete = signal(false);
  readonly deleting = signal(false);
  readonly deleteError = signal<string | null>(null);

  retry(): void {
    this.reload$.next();
  }

  askDelete(): void {
    this.deleteError.set(null);
    this.confirmingDelete.set(true);
  }

  cancelDelete(): void {
    this.confirmingDelete.set(false);
  }

  confirmDelete(recipe: Recipe): void {
    this.deleting.set(true);
    this.deleteError.set(null);
    this.recipes
      .delete(recipe.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => void this.router.navigateByUrl('/'),
        error: (err: unknown) => {
          if (isNotFound(err)) {
            // Already gone: the outcome the user wanted.
            void this.router.navigateByUrl('/');
            return;
          }
          this.deleting.set(false);
          this.deleteError.set(toErrorMessage(err));
        },
      });
  }
}
