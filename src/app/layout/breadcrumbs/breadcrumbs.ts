import { CommonModule } from '@angular/common';
import { Component, OnDestroy } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { Subscription, filter } from 'rxjs';
import { BreadcrumbContext, BreadcrumbParent, BreadcrumbsService } from './breadcrumbs.service';

interface BreadcrumbItem {
  label: string;
  url?: string;
  queryParams?: Record<string, string>;
}

@Component({
  selector: 'app-breadcrumbs',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './breadcrumbs.html',
  styleUrl: './breadcrumbs.css',
})
export class Breadcrumbs implements OnDestroy {
  private readonly subscriptions = new Subscription();
  private context: BreadcrumbContext | null = null;
  private currentUrl: string;

  constructor(private router: Router, private breadcrumbService: BreadcrumbsService) {
    this.currentUrl = this.router.url;
    this.subscriptions.add(this.breadcrumbService.context$.subscribe((context) => (this.context = context)));
    this.subscriptions.add(this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe((event) => {
      this.currentUrl = (event as NavigationEnd).urlAfterRedirects;
    }));
  }

  get items(): BreadcrumbItem[] {
    const tree = this.router.parseUrl(this.currentUrl);
    const segments = tree.root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    const path = `/${segments.join('/')}`;
    const query = tree.queryParams;
    const pageContext = this.context?.routePath === path ? this.context : null;
    const stateParent = history.state?.['breadcrumbParent'] as BreadcrumbParent | undefined;

    if (path === '/home' || path === '/explorar' && !query['q'] && !query['personId']) return [];

    if (stateParent && pageContext) {
      return this.withHome([
        ...(stateParent.ancestors ?? []),
        { label: stateParent.label, url: stateParent.url, queryParams: stateParent.queryParams },
        { label: pageContext.currentLabel },
      ]);
    }
    if (pageContext) {
      return this.withHome([...pageContext.parents, { label: pageContext.currentLabel }]);
    }

    if (segments[0] === 'catalogo-dinamico' && segments[1]) {
      return this.withHome([{ ...this.breadcrumbService.category(segments[1]) }]);
    }
    if (path === '/peliculas-series') {
      return this.withHome([{ label: 'Series y películas', url: '/peliculas-series' }]);
    }
    if (segments[0] === 'peliculas-series' && segments[1] === 'anadir') {
      const category = this.breadcrumbService.category(String(query['category'] ?? 'movie'));
      return this.withHome([category, { label: 'Crear ficha' }]);
    }
    if (segments[0] === 'ficha-comunidad' && segments[2] === 'editar') {
      const categoryValue = query['category'];
      return this.withHome([
        ...(categoryValue ? [this.breadcrumbService.category(String(categoryValue))] : []),
        { label: 'Editar ficha' },
      ]);
    }
    if (segments[0] === 'contenido' && segments.length >= 3) {
      const category = this.breadcrumbService.category(segments[1]);
      return this.withHome([category, { label: segments[1] === 'tv' ? 'Detalle de serie' : 'Detalle de película' }]);
    }
    if (segments[0] === 'ficha-comunidad' && segments.length === 2) {
      return this.withHome([{ label: 'Explorar', url: '/explorar' }, { label: 'Detalle de contenido' }]);
    }
    if (segments[0] === 'explorar' && query['q']) {
      return this.withHome([{ label: 'Explorar', url: '/explorar', queryParams: { q: String(query['q']) } }, { label: `Resultados: ${String(query['q'])}` }]);
    }
    if (segments[0] === 'explorar' && query['personId']) {
      return this.withHome([{ label: 'Explorar', url: '/explorar' }, { label: String(query['personName'] ?? 'Perfil') }]);
    }
    if (segments[0] === 'comunidades' && segments[1]) {
      return this.withHome([{ label: 'Explorar', url: '/explorar' }, { label: 'Comunidad' }]);
    }
    if (segments[0] === 'listas') return this.withHome([{ label: 'Mis listas', url: '/listas' }]);
    if (segments[0] === 'favoritos') return this.withHome([{ label: 'Favoritos', url: '/favoritos' }]);
    if (segments[0] === 'profile') return this.withHome([{ label: segments[1] ? 'Perfil' : 'Mi perfil' }]);
    if (segments[0] === 'explorar') return this.withHome([{ label: 'Explorar', url: '/explorar' }]);

    return [];
  }

  private withHome(items: BreadcrumbItem[]): BreadcrumbItem[] {
    if (items[0]?.url === '/home') return items;
    return [{ label: 'Inicio', url: '/home' }, ...items];
  }

  trackByLabel(index: number, item: BreadcrumbItem): string {
    return `${index}:${item.label}`;
  }

  ngOnDestroy(): void {
    this.subscriptions.unsubscribe();
  }
}
