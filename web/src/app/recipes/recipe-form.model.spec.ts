import { TestBed } from '@angular/core/testing';
import { FormControl, NonNullableFormBuilder } from '@angular/forms';
import {
  RECIPE_LIMITS,
  RecipeForm,
  buildIngredientRow,
  buildRecipeForm,
  fieldErrorMessage,
  mapServerErrors,
  notBlank,
  toSaveRequest,
} from './recipe-form.model';

describe('recipe form model', () => {
  let fb: NonNullableFormBuilder;
  let form: RecipeForm;

  beforeEach(() => {
    fb = TestBed.inject(NonNullableFormBuilder);
    form = buildRecipeForm(fb);
  });

  describe('notBlank', () => {
    it('rejects whitespace-only text', () => {
      expect(notBlank(new FormControl('   '))).toEqual({ blank: true });
    });

    it('leaves empty values to required, and accepts real text', () => {
      expect(notBlank(new FormControl(''))).toBeNull();
      expect(notBlank(new FormControl(' a '))).toBeNull();
    });
  });

  describe('validators match the API limits', () => {
    const cases = [
      { field: 'name', max: RECIPE_LIMITS.name },
      { field: 'instructions', max: RECIPE_LIMITS.instructions },
    ] as const;

    for (const { field, max } of cases) {
      it(`${field}: required, not blank, at most ${max} characters`, () => {
        const control = form.controls[field];
        expect(control.hasError('required')).toBe(true);

        control.setValue('  ');
        expect(control.hasError('blank')).toBe(true);

        control.setValue('a'.repeat(max));
        expect(control.valid).toBe(true);

        control.setValue('a'.repeat(max + 1));
        expect(control.hasError('maxlength')).toBe(true);
      });
    }

    it('ingredient name: required, not blank, at most 200 characters', () => {
      const row = buildIngredientRow(fb);
      const control = row.controls.name;
      expect(control.hasError('required')).toBe(true);
      control.setValue(' ');
      expect(control.hasError('blank')).toBe(true);
      control.setValue('a'.repeat(200));
      expect(control.valid).toBe(true);
      control.setValue('a'.repeat(201));
      expect(control.hasError('maxlength')).toBe(true);
    });

    it('quantity: required, not blank, at most 100 characters', () => {
      const row = buildIngredientRow(fb);
      const control = row.controls.quantity;
      expect(control.hasError('required')).toBe(true);
      control.setValue(' ');
      expect(control.hasError('blank')).toBe(true);
      control.setValue('a'.repeat(100));
      expect(control.valid).toBe(true);
      control.setValue('a'.repeat(101));
      expect(control.hasError('maxlength')).toBe(true);
    });

    it('allows no ingredients but not more than 100', () => {
      form.controls.name.setValue('Toast');
      form.controls.instructions.setValue('Toast it.');
      expect(form.valid).toBe(true);

      for (let i = 0; i < 101; i++) {
        form.controls.ingredients.push(buildIngredientRow(fb, { name: 'x', quantity: '1' }));
      }
      expect(form.controls.ingredients.hasError('maxItems')).toBe(true);
      form.controls.ingredients.removeAt(0);
      expect(form.controls.ingredients.valid).toBe(true);
    });
  });

  describe('fieldErrorMessage', () => {
    it('describes each error', () => {
      expect(fieldErrorMessage('Name', null)).toBeNull();
      expect(fieldErrorMessage('Name', { required: true })).toBe('Name is required.');
      expect(fieldErrorMessage('Name', { blank: true })).toBe('Name is required.');
      expect(fieldErrorMessage('Instructions', { maxlength: { requiredLength: 20000, actualLength: 20001 } })).toBe(
        'Instructions must be 20,000 characters or fewer.',
      );
    });

    it('prefers the server message', () => {
      expect(fieldErrorMessage('Name', { required: true, server: 'From the API.' })).toBe('From the API.');
    });
  });

  describe('mapServerErrors', () => {
    it('maps C# and JSON paths to form fields, case-insensitively', () => {
      const result = mapServerErrors({
        Name: ['Name is bad.'],
        'ingredients[1].Quantity': ['Quantity is bad.'],
        '$.ingredients[0].name': ['Could not read the name.'],
        Ingredients: ['Too many.'],
        request: ['The request field is required.'],
      });

      expect(result).toEqual([
        { target: { kind: 'field', field: 'name' }, messages: ['Name is bad.'] },
        { target: { kind: 'ingredient', index: 1, field: 'quantity' }, messages: ['Quantity is bad.'] },
        { target: { kind: 'ingredient', index: 0, field: 'name' }, messages: ['Could not read the name.'] },
        { target: { kind: 'field', field: 'ingredients' }, messages: ['Too many.'] },
        { target: { kind: 'form' }, messages: ['The request field is required.'] },
      ]);
    });

    it('returns nothing without errors', () => {
      expect(mapServerErrors(undefined)).toEqual([]);
    });
  });

  it('toSaveRequest trims every value', () => {
    form.controls.name.setValue('  Pancakes ');
    form.controls.instructions.setValue(' Mix. ');
    form.controls.ingredients.push(buildIngredientRow(fb, { name: ' flour ', quantity: ' 2 cups ' }));

    expect(toSaveRequest(form)).toEqual({
      name: 'Pancakes',
      instructions: 'Mix.',
      ingredients: [{ name: 'flour', quantity: '2 cups' }],
    });
  });
});
