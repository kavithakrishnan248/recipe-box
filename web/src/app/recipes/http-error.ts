import { HttpErrorResponse } from '@angular/common/http';
import { ProblemDetails } from './recipe.models';

/** A user-facing message for any error from RecipeService. */
export function toErrorMessage(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) {
      return "Can't reach the API. Is it running?";
    }
    const problem = problemOf(err);
    const message = problem?.title ?? problem?.detail;
    if (message) {
      return message;
    }
  }
  return 'Something went wrong. Please try again.';
}

/** The ProblemDetails body of an HTTP error, if it has one. */
export function problemOf(err: unknown): ProblemDetails | null {
  if (err instanceof HttpErrorResponse && err.error && typeof err.error === 'object') {
    return err.error as ProblemDetails;
  }
  return null;
}

export function isNotFound(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 404;
}

export function isConflict(err: unknown): boolean {
  return err instanceof HttpErrorResponse && err.status === 409;
}
