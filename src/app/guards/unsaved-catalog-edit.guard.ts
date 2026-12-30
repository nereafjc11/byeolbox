import { CanDeactivateFn } from '@angular/router';

export interface UnsavedChangesAware {
  canDeactivate(): boolean;
}

export const unsavedCatalogEditGuard: CanDeactivateFn<UnsavedChangesAware> = (component) =>
  component.canDeactivate();
