import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { Recipe, SaveRecipeRequest } from '../recipe.models';
import { RecipeService } from '../recipe.service';
import { RecipeFormComponent } from './recipe-form.component';

class StubRecipeService {
  get = vi.fn<(id: number) => Observable<Recipe>>();
  create = vi.fn<(req: SaveRecipeRequest) => Observable<Recipe>>();
  update = vi.fn<(id: number, req: SaveRecipeRequest) => Observable<void>>();
}

const pancakes: Recipe = {
  id: 5,
  name: 'Pancakes',
  instructions: 'Mix and fry.',
  createdAt: '2026-11-30T10:00:00+00:00',
  ingredients: [
    { id: 1, name: 'flour', quantity: '2 cups' },
    { id: 2, name: 'milk', quantity: '1 cup' },
  ],
};

describe('RecipeFormComponent', () => {
  let fixture: ComponentFixture<RecipeFormComponent>;
  let component: RecipeFormComponent;
  let stub: StubRecipeService;
  let navigate: ReturnType<typeof vi.spyOn>;
  let el: HTMLElement;

  const text = () => el.textContent ?? '';
  const $ = <T extends HTMLElement>(selector: string) => el.querySelector<T>(selector)!;
  const button = (label: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label)!;
  const saveButton = () => $<HTMLButtonElement>('button[type=submit]');

  async function settle(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Types like a user: sets the value, fires input, then blur (which marks the field touched). */
  function type(selector: string, value: string): void {
    const input = $<HTMLInputElement | HTMLTextAreaElement>(selector);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function fillValid(): void {
    type('#name', '  Pancakes ');
    type('#ingredient-0-quantity', ' 2 cups ');
    type('#ingredient-0-name', ' flour ');
    type('#instructions', ' Mix and fry. ');
  }

  async function create(id?: string): Promise<void> {
    fixture = TestBed.createComponent(RecipeFormComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    if (id !== undefined) {
      fixture.componentRef.setInput('id', id);
    }
    await settle();
  }

  beforeEach(() => {
    stub = new StubRecipeService();
    TestBed.configureTestingModule({
      imports: [RecipeFormComponent],
      providers: [provideRouter([]), { provide: RecipeService, useValue: stub }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  describe('validation (new recipe)', () => {
    beforeEach(() => create());

    it('starts with one empty ingredient row and Save disabled', () => {
      expect(text()).toContain('New recipe');
      expect(component.ingredients.length).toBe(1);
      expect(saveButton().disabled).toBe(true);
    });

    it('shows "required" messages once fields are touched', () => {
      type('#name', '');
      type('#instructions', '');
      type('#ingredient-0-quantity', '');
      type('#ingredient-0-name', '');

      expect(text()).toContain('Name is required.');
      expect(text()).toContain('Instructions is required.');
      expect(text()).toContain('Quantity is required.');
      expect(text()).toContain('Ingredient is required.');
      expect($('#name').getAttribute('aria-invalid')).toBe('true');
      expect($('#name').getAttribute('aria-describedby')).toBe('name-error');
    });

    it('does not show messages before a field is touched', () => {
      expect(el.querySelector('.field-error')).toBeNull();
    });

    it('treats a whitespace-only name as missing', () => {
      type('#name', '    ');
      expect(component.form.controls.name.hasError('blank')).toBe(true);
      expect(text()).toContain('Name is required.');
    });

    it('enforces the name limit of 200 characters', () => {
      type('#name', 'a'.repeat(200));
      expect(component.form.controls.name.valid).toBe(true);
      expect(text()).not.toContain('Name must be');

      type('#name', 'a'.repeat(201));
      expect(text()).toContain('Name must be 200 characters or fewer.');
    });

    it('enforces the instructions limit of 20,000 characters', () => {
      type('#instructions', 'a'.repeat(20_000));
      expect(component.form.controls.instructions.valid).toBe(true);

      type('#instructions', 'a'.repeat(20_001));
      expect(text()).toContain('Instructions must be 20,000 characters or fewer.');
    });

    it('enforces the ingredient name (200) and quantity (100) limits', () => {
      type('#ingredient-0-name', 'a'.repeat(200));
      type('#ingredient-0-quantity', 'a'.repeat(100));
      expect(component.ingredients.at(0).valid).toBe(true);

      type('#ingredient-0-name', 'a'.repeat(201));
      type('#ingredient-0-quantity', 'a'.repeat(101));
      expect(text()).toContain('Ingredient must be 200 characters or fewer.');
      expect(text()).toContain('Quantity must be 100 characters or fewer.');
    });

    it('keeps Save disabled until the whole form is valid', () => {
      type('#name', 'Pancakes');
      type('#instructions', 'Mix and fry.');
      expect(saveButton().disabled).toBe(true); // the empty ingredient row is still invalid

      type('#ingredient-0-quantity', '2 cups');
      type('#ingredient-0-name', 'flour');
      expect(saveButton().disabled).toBe(false);
    });

    it('adds and removes ingredient rows', () => {
      button('Add ingredient').click();
      fixture.detectChanges();
      expect(component.ingredients.length).toBe(2);
      expect(el.querySelector('#ingredient-1-name')).not.toBeNull();

      $<HTMLButtonElement>('button[aria-label="Remove ingredient 1"]').click();
      fixture.detectChanges();
      expect(component.ingredients.length).toBe(1);

      $<HTMLButtonElement>('button[aria-label="Remove ingredient 1"]').click();
      fixture.detectChanges();
      expect(component.ingredients.length).toBe(0);
      expect(text()).toContain('No ingredients.');
    });

    it('allows a recipe with no ingredients', () => {
      $<HTMLButtonElement>('button[aria-label="Remove ingredient 1"]').click();
      type('#name', 'Water');
      type('#instructions', 'Pour.');
      expect(saveButton().disabled).toBe(false);
    });

    it('stops adding rows at 100', () => {
      while (component.ingredients.length < 100) {
        button('Add ingredient').click();
      }
      fixture.detectChanges();
      expect(button('Add ingredient').disabled).toBe(true);

      component.addIngredient();
      expect(component.ingredients.length).toBe(100);
    });
  });

  describe('saving a new recipe', () => {
    beforeEach(() => create());

    it('disables Save and shows "Saving…" while the request is pending', () => {
      stub.create.mockReturnValue(NEVER);
      fillValid();

      saveButton().click();
      fixture.detectChanges();

      expect(saveButton().disabled).toBe(true);
      expect(saveButton().textContent).toContain('Saving…');
    });

    it('sends a trimmed request and returns to the list', () => {
      stub.create.mockReturnValue(of(pancakes));
      fillValid();

      saveButton().click();

      expect(stub.create).toHaveBeenCalledWith({
        name: 'Pancakes',
        instructions: 'Mix and fry.',
        ingredients: [{ name: 'flour', quantity: '2 cups' }],
      });
      expect(navigate).toHaveBeenCalledWith('/');
    });

    it('puts API validation errors on the matching fields and keeps the input', () => {
      stub.create.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 400,
              error: {
                title: 'One or more validation errors occurred.',
                errors: {
                  Name: ['That name is not allowed.'],
                  'Ingredients[0].Quantity': ['That quantity is not allowed.'],
                  Somewhere: ['Something else went wrong.'],
                },
              },
            }),
        ),
      );
      fillValid();

      saveButton().click();
      fixture.detectChanges();

      expect($('#name-error').textContent).toContain('That name is not allowed.');
      expect($('#ingredient-0-quantity-error').textContent).toContain('That quantity is not allowed.');
      expect($('.form-error').textContent).toContain('Something else went wrong.');
      expect(navigate).not.toHaveBeenCalled();
      expect($<HTMLInputElement>('#name').value).toBe('  Pancakes ');
      expect(saveButton().textContent).toContain('Save');
      expect(saveButton().disabled).toBe(true); // invalid until the user fixes the fields

      type('#name', 'Pancakes!');
      expect(el.querySelector('#name-error')).toBeNull();
    });

    it('shows a general message when the API cannot be reached', () => {
      stub.create.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
      fillValid();

      saveButton().click();
      fixture.detectChanges();

      expect($('.form-error').textContent).toContain("Can't reach the API");
      expect(saveButton().disabled).toBe(false);
    });
  });

  describe('editing', () => {
    it('loads the recipe into the form, rows included', async () => {
      stub.get.mockReturnValue(of(pancakes));
      await create('5');

      expect(stub.get).toHaveBeenCalledWith(5);
      expect(text()).toContain('Edit recipe');
      expect($<HTMLInputElement>('#name').value).toBe('Pancakes');
      expect(component.ingredients.length).toBe(2);
      expect($<HTMLInputElement>('#ingredient-1-name').value).toBe('milk');
      expect(saveButton().disabled).toBe(false);
    });

    it('saves with update(id, …) and returns to the list', async () => {
      stub.get.mockReturnValue(of(pancakes));
      stub.update.mockReturnValue(of(undefined));
      await create('5');

      type('#ingredient-0-quantity', '3 cups');
      saveButton().click();

      expect(stub.update).toHaveBeenCalledWith(5, {
        name: 'Pancakes',
        instructions: 'Mix and fry.',
        ingredients: [
          { name: 'flour', quantity: '3 cups' },
          { name: 'milk', quantity: '1 cup' },
        ],
      });
      expect(navigate).toHaveBeenCalledWith('/');
    });

    it('shows the conflict message with a Reload button on 409', async () => {
      stub.get.mockReturnValue(of(pancakes));
      stub.update.mockReturnValue(
        throwError(
          () =>
            new HttpErrorResponse({
              status: 409,
              error: { status: 409, detail: 'The recipe was changed or deleted by another request. Reload it and try again.' },
            }),
        ),
      );
      await create('5');

      saveButton().click();
      fixture.detectChanges();

      expect(text()).toContain('The recipe was changed or deleted by another request.');
      expect(button('Reload')).toBeDefined();
    });

    it('shows "Recipe not found" when the recipe does not exist', async () => {
      stub.get.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
      await create('999');

      expect(text()).toContain('Recipe not found');
      expect(el.querySelector('form')).toBeNull();
    });

    it('shows an error with Retry when loading fails', async () => {
      stub.get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 0 })));
      await create('5');
      expect(text()).toContain("Can't reach the API");

      stub.get.mockReturnValue(of(pancakes));
      button('Retry').click();
      await settle();
      expect($<HTMLInputElement>('#name').value).toBe('Pancakes');
    });
  });
});
