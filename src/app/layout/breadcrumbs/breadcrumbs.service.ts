import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface BreadcrumbLink {
  label: string;
  url: string;
  queryParams?: Record<string, string>;
}

export interface BreadcrumbContext {
  routePath: string;
  parents: BreadcrumbLink[];
  currentLabel: string;
}

export interface BreadcrumbParent {
  label: string;
  url: string;
  queryParams?: Record<string, string>;
  ancestors?: BreadcrumbLink[];
}

@Injectable({ providedIn: 'root' })
export class BreadcrumbsService {
  private readonly contextSubject = new BehaviorSubject<BreadcrumbContext | null>(null);
  readonly context$ = this.contextSubject.asObservable();

  setContext(context: BreadcrumbContext): void {
    this.contextSubject.next(context);
  }

  category(value: string | null | undefined): BreadcrumbLink {
    const slug = (value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/movie|film|pelicula|serie|television|^tv$|cine|anime|variety/.test(slug)) {
      return { label: 'Series y películas', url: '/peliculas-series' };
    }
    if (/book|libro|lectura/.test(slug)) return { label: 'Libros', url: '/catalogo-dinamico/libros' };
    if (/music|musica/.test(slug)) return { label: 'Música', url: '/catalogo-dinamico/musica' };
    if (/skincare|cuidado.?piel|beauty|belleza|maquillaje/.test(slug)) {
      return { label: 'Skincare y belleza', url: '/catalogo-dinamico/skincare' };
    }
    if (/fashion|moda|estilo|ropa/.test(slug)) {
      return { label: 'Moda y estilo', url: '/catalogo-dinamico/moda-estilo' };
    }
    if (/travel|viaje|turismo|aventura/.test(slug)) return { label: 'Viajes', url: '/catalogo-dinamico/viajes' };
    if (/other|otro|misc/.test(slug)) return { label: 'Otros', url: '/catalogo-dinamico/otros' };

    const safeSlug = slug || 'otros';
    return { label: value || 'Otros', url: `/catalogo-dinamico/${safeSlug}` };
  }
}
