import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { Recipe } from '../recipe.models';
import { RecipeService } from '../recipe.service';
import { RecipeDetailComponent } from './recipe-detail.component';

class StubRecipeService {
  get = vi.fn<(id: number) => Observable<Recipe>>();
  delete = vi.fn<(id: number) => Observable<void>>();
}

const pancakes: Recipe = {
  id: 1,
  name: 'Pancakes',
  instructions: 'Mix.\nFry.',
  createdAt: '2026-11-30T10:00:00+00:00',
  ingredients: [{ id: 1, name: 'flour', quantity: '2 cups' }],
};

describe('RecipeDetailComponent', () => {
  let fixture: ComponentFixture<RecipeDetailComponent>;
  let stub: StubRecipeService;
  let navigate: ReturnType<typeof vi.spyOn>;
  let el: HTMLElement;

  const text = () => el.textContent ?? '';
  const button = (label: string) =>
    Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === label);

  async function show(id: string): Promise<void> {
    fixture = TestBed.createComponent(RecipeDetailComponent);
    el = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    stub = new StubRecipeService();
    TestBed.configureTestingModule({
      imports: [RecipeDetailComponent],
      providers: [provideRouter([]), { provide: RecipeService, useValue: stub }],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  it('shows the name, ingredients and instructions', async () => {
    stub.get.mockReturnValue(of(pancakes));
    await show('1');

    expect(stub.get).toHaveBeenCalledWith(1);
    expect(el.querySelector('h2')?.textContent).toContain('Pancakes');
    expect(text()).toContain('2 cups flour');
    expect(el.querySelector('.instructions')?.textContent).toContain('Mix.\nFry.');
    const edit = el.querySelector<HTMLAnchorElement>('a.button');
    expect(edit?.getAttribute('href')).toBe('/recipes/1/edit');
  });

  it('shows "Recipe not found" for a 404', async () => {
    stub.get.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    await show('99');
    expect(text()).toContain('Recipe not found');
  });

  it('treats a non-numeric id as not found without calling the API', async () => {
    await show('abc');
    expect(stub.get).not.toHaveBeenCalled();
    expect(text()).toContain('Recipe not found');
  });

  it('asks for confirmation before deleting, and Cancel deletes nothing', async () => {
    stub.get.mockReturnValue(of(pancakes));
    await show('1');

    button('Delete')!.click();
    fixture.detectChanges();
    expect(text()).toContain(`Delete "Pancakes"? This can't be undone.`);
    expect(stub.delete).not.toHaveBeenCalled();

    button('Cancel')!.click();
    fixture.detectChanges();
    expect(text()).not.toContain("This can't be undone.");
    expect(stub.delete).not.toHaveBeenCalled();
  });

  it('deletes after confirmation and returns to the list', async () => {
    stub.get.mockReturnValue(of(pancakes));
    stub.delete.mockReturnValue(of(undefined));
    await show('1');

    button('Delete')!.click();
    fixture.detectChanges();
    button('Confirm delete')!.click();

    expect(stub.delete).toHaveBeenCalledWith(1);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('shows the error and stays on the page when delete fails', async () => {
    stub.get.mockReturnValue(of(pancakes));
    stub.delete.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    await show('1');

    button('Delete')!.click();
    fixture.detectChanges();
    button('Confirm delete')!.click();
    fixture.detectChanges();

    expect(text()).toContain("Can't reach the API");
    expect(navigate).not.toHaveBeenCalled();
    expect(button('Confirm delete')!.disabled).toBe(false);
  });
});
