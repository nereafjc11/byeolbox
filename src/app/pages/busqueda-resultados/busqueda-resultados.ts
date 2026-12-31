import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { CommunityCatalogItem, CommunityCatalogService } from '../../services/community-catalog.service';
import { TmdbService, CatalogItem } from '../../services/tmdb.service';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';
import { CommunityCategory } from '../../models/community-catalog.model';

type SearchCategory = 'all' | CommunityCategory;

interface SearchResult {
  id: string;
  title: string;
  category: CommunityCategory;
  image: string;
  subtitle: string;
  description: string;
  route: string[];
}

@Component({
  selector: 'app-busqueda-resultados',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './busqueda-resultados.html',
  styleUrl: './busqueda-resultados.css',
})
export class BusquedaResultados implements OnInit {
  query = '';
  selectedCategory: SearchCategory = 'all';
  results: SearchResult[] = [];
  loading = false;
  error = '';
  partialFailure = false;
  private requestId = 0;

  private readonly categoryLabels: Record<CommunityCategory, string> = {
    movie: 'Películas',
    tv: 'Series',
    music: 'Música',
    book: 'Libros',
    skincare: 'Skincare',
    fashion: 'Moda y estilo',
    travel: 'Viajes',
    other: 'Otros',
  };

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private tmdb: TmdbService,
    private communityCatalog: CommunityCatalogService,
    private breadcrumbs: BreadcrumbsService,
    private cdr: ChangeDetectorRef,
    private destroyRef: DestroyRef,
  ) {}

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      const nextQuery = (params.get('q') ?? '').trim();
      const requestedCategory = params.get('category') as SearchCategory | null;
      this.selectedCategory = this.isCategory(requestedCategory) ? requestedCategory : 'all';

      // When entering search results, keep the global query only for the global search route.
      // When navigating away to a catalog, clear the query parameter to avoid contamination.
      const currentPath = this.router.url.split('?')[0];
      const isSearchRoute = currentPath.includes('/buscar');

      if (isSearchRoute) {
        if (nextQuery !== this.query) {
          this.query = nextQuery;
          void this.runSearch(nextQuery);
        }
      } else {
        // Non-search route (catalog): clear query and run search with empty query
        // (catalog has its own independent search mechanism)
        this.query = '';
        this.selectedCategory = this.isCategory(requestedCategory) ? requestedCategory : 'all';
        // Do NOT run global search; let the catalog use its own filter
      }

      this.breadcrumbs.setContext({
        routePath: currentPath,
        parents: [{ label: 'Explorar', url: '/explorar' }],
        currentLabel: isSearchRoute ? 'Resultados de búsqueda' : 'Explorar',
      });
      this.cdr.markForCheck();
    });
  }

  private isCategory(value: SearchCategory | null): value is SearchCategory {
    return value === 'all' || value === 'movie' || value === 'tv' || value === 'music'
      || value === 'book' || value === 'skincare' || value === 'fashion'
      || value === 'travel' || value === 'other';
  }

  private async runSearch(query: string): Promise<void> {
    const request = ++this.requestId;
    this.results = [];
    this.error = '';
    this.partialFailure = false;
    if (query.length < 2) {
      this.loading = false;
      this.error = query ? 'Escribe al menos 2 caracteres para buscar.' : '';
      this.cdr.markForCheck();
      return;
    }

    this.loading = true;
    this.cdr.markForCheck();
    // Buscar en TMDB (películas y series) y catálogo comunitario (música, libros, skincare, moda, viajes, otros)
    const [movies, series, community] = await Promise.allSettled([
      this.tmdb.search(query, 'movie'),
      this.tmdb.search(query, 'tv'),
      this.communityCatalog.search(query),
    ]);
    if (request !== this.requestId) return;

    const movieItems = movies.status === 'fulfilled' ? movies.value ?? [] : [];
    const seriesItems = series.status === 'fulfilled' ? series.value ?? [] : [];
    const communityItems = community.status === 'fulfilled' ? community.value ?? [] : [];
    this.results = this.buildResults(movieItems, seriesItems, communityItems);
    const failedCount = [movies, series, community].filter(result => result.status === 'rejected').length;
    this.partialFailure = failedCount > 0;
    if (this.results.length === 0 && failedCount === 3) {
      this.error = 'No se pudieron consultar las fuentes de búsqueda. Inténtalo de nuevo.';
    }
    this.loading = false;
    this.cdr.markForCheck();
  }

  private buildResults(
    movies: CatalogItem[],
    series: CatalogItem[],
    communityItems: CommunityCatalogItem[],
  ): SearchResult[] {
    const results: SearchResult[] = [
      ...movies.map(item => this.tmdbResult(item, 'movie')),
      ...series.map(item => this.tmdbResult(item, 'tv')),
    ];
    // Add community items, avoiding duplicates with TMDB items having the same id
    const tmdbKeys = new Set(results.map(item => `${item.category}:${item.id}`));
    for (const item of communityItems) {
      if (item.tmdb_id && (item.content_type === 'movie' || item.content_type === 'tv')
        && tmdbKeys.has(`${item.content_type}:${item.tmdb_id}`)) continue;
      results.push(this.communityResult(item));
    }
    // Ensure music items from community catalog are not filtered out;
    // they have content_type='music' and will appear under the "Música" filter.
    return results;
  }

  private tmdbResult(item: CatalogItem, category: 'movie' | 'tv'): SearchResult {
    const title = item.title || item.name || 'Sin título';
    const date = item.release_date || item.first_air_date || '';
    const year = date ? date.slice(0, 4) : '';
    return {
      id: String(item.id),
      title,
      category,
      image: this.tmdb.getPoster(item.poster_path, 'w342'),
      subtitle: [this.categoryLabels[category], year].filter(Boolean).join(' · '),
      description: this.summary(item.overview),
      route: ['/contenido', category, String(item.id)],
    };
  }

  private communityResult(item: CommunityCatalogItem): SearchResult {
    const category = this.normalizeCategory(item.content_type);
    const detailValue = Object.entries(item.details ?? {}).find(([key, value]) =>
      ['artist', 'author', 'brand', 'album', 'destination', 'creator'].includes(key)
      && typeof value === 'string' && value.trim()
    )?.[1];
    return {
      id: item.id,
      title: item.title,
      category,
      image: item.poster_url || 'assets/images/no-poster.png',
      subtitle: [this.categoryLabels[category], item.release_year, detailValue].filter(Boolean).join(' · '),
      description: this.summary(item.overview),
      route: ['/ficha-comunidad', item.id],
    };
  }

  private normalizeCategory(value: string): CommunityCategory {
    return value === 'movie' || value === 'tv' || value === 'music' || value === 'book'
      || value === 'skincare' || value === 'fashion' || value === 'travel' || value === 'other'
      ? value : 'other';
  }

  private summary(value: string | null | undefined): string {
    const text = (value ?? '').replace(/\s+/g, ' ').trim();
    if (text.length <= 150) return text;
    return `${text.slice(0, 147).trimEnd()}…`;
  }

  get filteredResults(): SearchResult[] {
    return this.selectedCategory === 'all'
      ? this.results
      : this.results.filter(result => result.category === this.selectedCategory);
  }

  get availableFilters(): Array<{ id: SearchCategory; label: string; count: number }> {
    const counts = new Map<CommunityCategory, number>();
    for (const result of this.results) counts.set(result.category, (counts.get(result.category) ?? 0) + 1);
    const filters: Array<{ id: SearchCategory; label: string; count: number }> = [
      { id: 'all', label: 'Todo', count: this.results.length },
    ];
    for (const [id, count] of counts) filters.push({ id, label: this.categoryLabels[id], count });
    return filters;
  }

  selectCategory(category: SearchCategory): void {
    this.selectedCategory = category;
    // When switching category, clear the global query to avoid contaminating the URL.
    // The global search query is only preserved when explicitly on the /buscar route.
    void this.router.navigate(['/buscar'], {
      queryParams: { category: category === 'all' ? null : category },
    });
  }

  categoryLabel(category: CommunityCategory): string {
    return this.categoryLabels[category];
  }
}
