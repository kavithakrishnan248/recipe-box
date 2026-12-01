import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { Ingredient, Recipe, SaveRecipeRequest } from './recipe.models';

/** Must match api/Dtos/SaveRecipeRequest.cs. */
export const RECIPE_LIMITS = {
  name: 200,
  instructions: 20_000,
  ingredientName: 200,
  quantity: 100,
  maxIngredients: 100,
} as const;

/** Rejects whitespace-only text, like the API's [Required]. Empty values are left to Validators.required. */
export const notBlank: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const value: unknown = control.value;
  return typeof value === 'string' && value.length > 0 && value.trim().length === 0 ? { blank: true } : null;
};

/** Fails when a FormArray has more than `max` items. */
export function maxItems(max: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null =>
    control instanceof FormArray && control.length > max ? { maxItems: { max, actual: control.length } } : null;
}

export type IngredientRow = FormGroup<{
  name: FormControl<string>;
  quantity: FormControl<string>;
}>;

export type RecipeForm = FormGroup<{
  name: FormControl<string>;
  instructions: FormControl<string>;
  ingredients: FormArray<IngredientRow>;
}>;

export function buildIngredientRow(fb: NonNullableFormBuilder, value?: Partial<Ingredient>): IngredientRow {
  return fb.group({
    name: [value?.name ?? '', [Validators.required, notBlank, Validators.maxLength(RECIPE_LIMITS.ingredientName)]],
    quantity: [value?.quantity ?? '', [Validators.required, notBlank, Validators.maxLength(RECIPE_LIMITS.quantity)]],
  });
}

export function buildRecipeForm(fb: NonNullableFormBuilder): RecipeForm {
  return fb.group({
    name: ['', [Validators.required, notBlank, Validators.maxLength(RECIPE_LIMITS.name)]],
    instructions: ['', [Validators.required, notBlank, Validators.maxLength(RECIPE_LIMITS.instructions)]],
    ingredients: fb.array<IngredientRow>([], { validators: maxItems(RECIPE_LIMITS.maxIngredients) }),
  });
}

/** Replaces the form's contents with a loaded recipe, rebuilding the ingredient rows. */
export function fillRecipeForm(form: RecipeForm, fb: NonNullableFormBuilder, recipe: Recipe): void {
  form.controls.ingredients.clear();
  for (const ingredient of recipe.ingredients) {
    form.controls.ingredients.push(buildIngredientRow(fb, ingredient));
  }
  form.patchValue({ name: recipe.name, instructions: recipe.instructions });
  form.markAsPristine();
}

/** The request body, trimmed the way the API validates it. */
export function toSaveRequest(form: RecipeForm): SaveRecipeRequest {
  const v = form.getRawValue();
  return {
    name: v.name.trim(),
    instructions: v.instructions.trim(),
    ingredients: v.ingredients.map((i) => ({ name: i.name.trim(), quantity: i.quantity.trim() })),
  };
}

/** One message for a control's current errors, or null. `label` is e.g. "Name". */
export function fieldErrorMessage(label: string, errors: ValidationErrors | null): string | null {
  if (!errors) {
    return null;
  }
  const server: unknown = errors['server'];
  if (typeof server === 'string') {
    return server;
  }
  if (errors['required'] || errors['blank']) {
    return `${label} is required.`;
  }
  const maxlength = errors['maxlength'] as { requiredLength: number } | undefined;
  if (maxlength) {
    return `${label} must be ${maxlength.requiredLength.toLocaleString('en-US')} characters or fewer.`;
  }
  const maxItemsError = errors['maxItems'] as { max: number } | undefined;
  if (maxItemsError) {
    return `A recipe can have at most ${maxItemsError.max} ingredients.`;
  }
  return `${label} is invalid.`;
}

export type ServerErrorTarget =
  | { kind: 'field'; field: 'name' | 'instructions' | 'ingredients' }
  | { kind: 'ingredient'; index: number; field: 'name' | 'quantity' }
  | { kind: 'form' };

export interface ServerError {
  target: ServerErrorTarget;
  messages: string[];
}

/**
 * Maps ProblemDetails `errors` keys to form controls. Keys come as C# paths ("Name",
 * "Ingredients[0].Quantity") or, for malformed JSON, JSON paths ("$.ingredients[0].name").
 */
export function mapServerErrors(errors: Record<string, string[]> | undefined | null): ServerError[] {
  if (!errors) {
    return [];
  }
  return Object.entries(errors).map(([key, messages]) => ({
    target: parseErrorKey(key),
    messages: Array.isArray(messages) ? messages : [String(messages)],
  }));
}

function parseErrorKey(key: string): ServerErrorTarget {
  const path = key.trim().replace(/^\$\.?/, '');
  const row = /^ingredients\[(\d+)\]\.(name|quantity)$/i.exec(path);
  if (row) {
    return { kind: 'ingredient', index: Number(row[1]), field: row[2].toLowerCase() as 'name' | 'quantity' };
  }
  const field = /^(name|instructions|ingredients)$/i.exec(path);
  if (field) {
    return { kind: 'field', field: field[1].toLowerCase() as 'name' | 'instructions' | 'ingredients' };
  }
  return { kind: 'form' };
}
