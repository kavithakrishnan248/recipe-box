import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, Subject, map, of, switchMap, tap } from 'rxjs';
import { isConflict, isNotFound, problemOf, toErrorMessage } from '../http-error';
import { RecipeLoadState, loadRecipe, parseRecipeId } from '../recipe-load';
import {
  RECIPE_LIMITS,
  buildIngredientRow,
  buildRecipeForm,
  fieldErrorMessage,
  fillRecipeForm,
  mapServerErrors,
  toSaveRequest,
} from '../recipe-form.model';
import { RecipeService } from '../recipe.service';

/** 'ready' means the form can be shown: a new recipe, or an existing one loaded into the form. */
type FormLoadState = Exclude<RecipeLoadState, { status: 'loaded' }> | { status: 'ready' };

const CONFLICT_FALLBACK = 'This recipe was changed or deleted by someone else. Reload it and try again.';

@Component({
  selector: 'app-recipe-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './recipe-form.component.html',
  styleUrl: './recipe-form.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecipeFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly recipes = inject(RecipeService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Bound from the :id route param; undefined on /recipes/new. */
  readonly id = input<string>();
  readonly isEdit = computed(() => this.id() !== undefined);
  readonly cancelLink = computed(() => (this.isEdit() ? ['/recipes', this.id()] : ['/']));

  readonly limits = RECIPE_LIMITS;
  readonly form = buildRecipeForm(this.fb);
  readonly ingredients = this.form.controls.ingredients;

  private readonly reload$ = new Subject<void>();

  readonly loadState = toSignal(
    toObservable(this.id).pipe(
      switchMap((id): Observable<FormLoadState> => {
        if (id === undefined) {
          if (this.ingredients.length === 0) {
            this.ingredients.push(buildIngredientRow(this.fb));
          }
          return of({ status: 'ready' });
        }
        return loadRecipe(this.recipes, of(id), this.reload$).pipe(
          tap((s) => {
            if (s.status === 'loaded') {
              fillRecipeForm(this.form, this.fb, s.recipe);
            }
          }),
          map((s): FormLoadState => (s.status === 'loaded' ? { status: 'ready' } : s)),
        );
      }),
    ),
    { initialValue: { status: 'loading' } as FormLoadState },
  );

  readonly saving = signal(false);
  readonly formErrors = signal<string[]>([]);
  readonly conflictMessage = signal<string | null>(null);
  readonly gone = signal(false);

  /** The message to show under a control, once the user has touched it. */
  errorFor(control: AbstractControl, label: string): string | null {
    return control.touched ? fieldErrorMessage(label, control.errors) : null;
  }

  addIngredient(): void {
    if (this.ingredients.length >= RECIPE_LIMITS.maxIngredients) {
      return;
    }
    this.ingredients.push(buildIngredientRow(this.fb));
    const index = this.ingredients.length - 1;
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLInputElement>(`#ingredient-${index}-quantity`)?.focus(),
      { injector: this.injector },
    );
  }

  removeIngredient(index: number): void {
    this.ingredients.removeAt(index);
    this.ingredients.markAsDirty();
  }

  reload(): void {
    this.conflictMessage.set(null);
    this.formErrors.set([]);
    this.reload$.next();
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.saving()) {
      return;
    }

    const request = toSaveRequest(this.form);
    let save$: Observable<unknown>;
    if (this.isEdit()) {
      const id = parseRecipeId(this.id());
      if (id === null) {
        this.gone.set(true);
        return;
      }
      save$ = this.recipes.update(id, request);
    } else {
      save$ = this.recipes.create(request);
    }

    this.saving.set(true);
    this.formErrors.set([]);
    this.conflictMessage.set(null);
    this.gone.set(false);

    save$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => void this.router.navigateByUrl('/'),
      error: (err: unknown) => {
        this.showSaveError(err);
        this.saving.set(false);
      },
    });
  }

  private showSaveError(err: unknown): void {
    if (isConflict(err)) {
      this.conflictMessage.set(problemOf(err)?.detail ?? CONFLICT_FALLBACK);
      return;
    }
    if (isNotFound(err) && this.isEdit()) {
      this.gone.set(true);
      return;
    }

    const serverErrors = mapServerErrors(problemOf(err)?.errors);
    if (serverErrors.length === 0) {
      this.formErrors.set([toErrorMessage(err)]);
      return;
    }

    const unmatched: string[] = [];
    for (const { target, messages } of serverErrors) {
      const text = messages.join(' ');
      let control: AbstractControl | undefined;
      if (target.kind === 'field') {
        control = this.form.controls[target.field];
      } else if (target.kind === 'ingredient') {
        control = this.ingredients.at(target.index)?.controls[target.field];
      }
      if (control) {
        control.setErrors({ ...control.errors, server: text });
        control.markAsTouched();
      } else {
        unmatched.push(text);
      }
    }
    this.formErrors.set(unmatched);
  }
}
