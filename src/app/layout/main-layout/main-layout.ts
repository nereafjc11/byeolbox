import {
  Component,
  OnInit,
  OnDestroy,
  ChangeDetectorRef,
  HostListener
} from '@angular/core';
import {
  ActivatedRoute,
  Router,
  NavigationEnd,
  RouterOutlet,
  RouterLink,
  RouterLinkActive
} from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { SupabaseService } from '../../services/supabase.service';
import { CategoriesService } from '../../services/categories.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { GlobalSearchService } from '../../services/global-search.service';
import { ProfileService } from '../../services/profile.service';
import { CommunityCatalogService, CommunityCatalogItem } from '../../services/community-catalog.service';
import { TmdbService, CatalogItem, PersonItem } from '../../services/tmdb.service';
import { Breadcrumbs } from '../breadcrumbs/breadcrumbs';
import { BottomNav } from '../bottom-nav/bottom-nav';

interface NotificationItem {
  id: string;
  actor_id: string;
  type: string;
  is_read: boolean;
  created_at: string;
  actorName: string;
  actorUsername: string | null;
  actorAvatar: string | null;
}

interface PublicUserResult {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  isFollowing: boolean;
}

/** Enlace canónico de un universo en la sidebar (slug + nombre visible). */
interface SidebarUniverse {
  slug: string;
  name: string;
}

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule, Breadcrumbs, BottomNav],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.css'
})
export class MainLayout implements OnInit, OnDestroy {
  menuOpen = false;
  themeMode: 'light' | 'dark' = 'light';
  loadingUser = true;
  /** true si la carga de intereses falló (estado distinto de "vacío"). */
  interestsError = false;
  myCategories: any[] = [];
  profileName = 'Mi cuenta';
  avatarUrl: string | null = null;

  globalQuery = '';
  searchOpen = false;
  searchLoading = false;
  searchSubmitted = false;
  pageTitle = 'Byeolbox';
  movieResults: CatalogItem[] = [];
  tvResults: CatalogItem[] = [];
  catalogResults: CommunityCatalogItem[] = [];
  peopleResults: PersonItem[] = [];
  userResults: PublicUserResult[] = [];
  currentUserId: string | null = null;
  searchFollowLoading = new Set<string>();
  notifications: NotificationItem[] = [];
  unreadNotificationCount = 0;
  notificationsLoading = false;
  notificationsError = '';
  notificationsOpen = false;
  notificationsPinned = false;
  loggingOut = false;
  logoutError = '';
  private notificationsRequest = 0;
  private searchRequest = 0;
  private authSubscription: { unsubscribe: () => void } | null = null;
  private searchSubscription?: Subscription;
  private routeQuerySubscription?: Subscription;
  private profileUpdatedSubscription?: Subscription;
  private routerEventSubscription?: Subscription;
  private activeDetailCategoryPath: string | null = null;
  private activeDetailCategoryRequest = 0;
  private searchInput = new Subject<string>();

  /**
   * Los siete universos de Byeolbox. Se muestran en la sidebar cuando el
   * usuario no tiene intereses seleccionados o su carga falla, para que
   * los universos siempre sean accesibles. El slug es el canónico de
   * `getCategoryRoute()`/`categoryPathFromValue()` (p.ej. `skincare`
   * resuelve a /catalogo-dinamico/skincare).
   */
  readonly universes: SidebarUniverse[] = [
    { slug: 'peliculas-series', name: 'Series y películas' },
    { slug: 'libros', name: 'Libros' },
    { slug: 'musica', name: 'Música' },
    { slug: 'skincare', name: 'Skincare y belleza' },
    { slug: 'moda-estilo', name: 'Moda y estilo' },
    { slug: 'viajes', name: 'Viajes' },
    { slug: 'otros', name: 'Otros' }
  ];

  constructor(
    private supabaseService: SupabaseService,
    private route: ActivatedRoute,
    private categoriesService: CategoriesService,
    private preferencesService: UserPreferencesService,
    private globalSearchService: GlobalSearchService,
    private communityCatalogService: CommunityCatalogService,
    private profileService: ProfileService,
    public tmdbService: TmdbService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadThemePreference();

    const { data } = this.supabaseService.client.auth.onAuthStateChange(
      (_event, session) => { void this.loadUserData(session?.user.id ?? null); }
    );
    this.authSubscription = data.subscription;

    this.searchSubscription = this.searchInput.pipe(
      debounceTime(350), distinctUntilChanged()
    ).subscribe(query => { void this.runGlobalSearch(query); });
    this.routeQuerySubscription = this.route.queryParamMap.subscribe(params => {
      if (this.router.url.startsWith('/buscar')) {
        this.globalQuery = params.get('q') ?? '';
        this.cdr.markForCheck();
      }
    });
    this.profileUpdatedSubscription = this.profileService.profileUpdated$.subscribe(() => {
      if (this.currentUserId) void this.loadUserData(this.currentUserId);
    });
    this.routerEventSubscription = this.router.events.subscribe(event => {
      if (event instanceof NavigationEnd) {
        void this.syncActiveDetailCategory(event.urlAfterRedirects);
        this.updatePageTitle(event.urlAfterRedirects);
      }
    });
    void this.syncActiveDetailCategory(this.router.url);
  }

  ngOnDestroy(): void {
    this.authSubscription?.unsubscribe();
    this.searchSubscription?.unsubscribe();
    this.routeQuerySubscription?.unsubscribe();
    this.profileUpdatedSubscription?.unsubscribe();
    this.routerEventSubscription?.unsubscribe();
  }

  onGlobalSearchChange(): void {
    const query = this.globalQuery.trim();
    this.searchOpen = query.length >= 2;
    this.searchSubmitted = false;
    if (query.length < 2) {
      this.searchRequest++;
      this.clearResults();
      this.searchLoading = false;
      this.globalSearchService.search('');
      return;
    }
    this.searchLoading = true;
    this.searchInput.next(query);
  }

  onSearchFocus(): void {
    if (this.globalQuery.trim().length >= 2) this.searchOpen = true;
  }

@HostListener('document:click', ['$event'])
onDocumentClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;

  if (!target?.closest('.global-search')) {
    this.searchOpen = false;
  }

  if (!target?.closest('.notification-wrapper')) {
    this.notificationsOpen = false;
    this.notificationsPinned = false;
  }

  this.cdr.markForCheck();
}

  @HostListener('document:keydown.escape')
onEscape(): void {
  this.searchOpen = false;
  this.closeNotifications();
  this.menuOpen = false;
  this.cdr.markForCheck();
}

  private async runGlobalSearch(query: string): Promise<void> {
    if (query.length < 2) return;
    const request = ++this.searchRequest;
    this.globalSearchService.search(query);
    const [movies, series, people, users, catalog] = await Promise.allSettled([
      this.tmdbService.search(query, 'movie'),
      this.tmdbService.search(query, 'tv'),
      this.tmdbService.searchPeople(query),
      this.supabaseService.client.from('profiles')
        .select('id, username, display_name, avatar_url')
        .or(`username.ilike.%${this.escapeSearch(query)}%,display_name.ilike.%${this.escapeSearch(query)}%`)
        .limit(5),
      this.communityCatalogService.search(query)
    ]);
    if (request !== this.searchRequest) return;
    this.movieResults = movies.status === 'fulfilled' ? (movies.value ?? []).slice(0, 4) : [];
    this.tvResults = series.status === 'fulfilled' ? (series.value ?? []).slice(0, 4) : [];
    this.catalogResults = catalog.status === 'fulfilled' ? catalog.value.slice(0, 5) : [];
    this.peopleResults = people.status === 'fulfilled' ? (people.value?.results ?? []).slice(0, 4) : [];
    this.userResults = users.status === 'fulfilled' && !users.value.error
      ? ((users.value.data ?? []) as Omit<PublicUserResult, 'isFollowing'>[])
          .slice(0, 5)
          .map(user => ({ ...user, isFollowing: false }))
      : [];

    if (this.userResults.length > 0 && this.currentUserId) {
      const followStates = await Promise.all(
        this.userResults
          .filter(user => user.id !== this.currentUserId)
          .map(async user => ({
            id: user.id,
            following: await this.profileService.isFollowing(user.id)
          }))
      );

      if (request !== this.searchRequest) return;

      for (const state of followStates) {
        const user = this.userResults.find(item => item.id === state.id);
        if (user) user.isFollowing = state.following;
      }
    }

    this.searchLoading = false;
    this.cdr.markForCheck();
  }

  private escapeSearch(value: string): string {
    return value.replace(/[,%()]/g, ' ').trim();
  }

  get hasSearchResults(): boolean {
    return !!(this.movieResults.length || this.tvResults.length || this.catalogResults.length || this.peopleResults.length || this.userResults.length);
  }

  private clearResults(): void {
    this.movieResults = [];
    this.tvResults = [];
    this.catalogResults = [];
    this.peopleResults = [];
    this.userResults = [];
  }

  clearGlobalSearch(): void {
    this.globalQuery = '';
    this.searchRequest++;
    this.searchOpen = false;
    this.searchLoading = false;
    this.clearResults();
    this.globalSearchService.search('');
    if (this.router.url.startsWith('/buscar')) void this.router.navigate(['/buscar']);
  }

  openContent(item: CatalogItem, type: 'movie' | 'tv'): void {
    this.searchOpen = false;
    const query = this.globalQuery.trim();
    void this.router.navigate(['/contenido', type, item.id], {
      state: { breadcrumbParent: { label: 'Explorar', url: '/explorar', ...(query ? { queryParams: { q: query } } : {}) } },
    });
  }

  openPerson(person: PersonItem): void {
    this.searchOpen = false;
    void this.router.navigate(['/explorar'], {
      queryParams: { personId: person.id, personName: person.name }
    });
  }

  async toggleSearchFollow(user: PublicUserResult): Promise<void> {
    if (!this.currentUserId || user.id === this.currentUserId || this.searchFollowLoading.has(user.id)) {
      return;
    }

    this.searchFollowLoading.add(user.id);
    this.cdr.markForCheck();

    try {
      if (user.isFollowing) {
        await this.profileService.unfollowUser(user.id);
        user.isFollowing = false;
      } else {
        await this.profileService.followUser(user.id);
        user.isFollowing = true;
      }
    } catch (error) {
      console.error('Error al actualizar el seguimiento desde el buscador:', error);
    } finally {
      this.searchFollowLoading.delete(user.id);
      this.cdr.markForCheck();
    }
  }


closeNotifications(): void {
  this.notificationsOpen = false;
  this.notificationsPinned = false;
}

async toggleNotifications(): Promise<void> {
  if (this.notificationsPinned) {
    // Segundo clic: cerrar el panel
    this.closeNotifications();
    this.cdr.markForCheck();
    return;
  }

  // Primer clic: dejar el panel fijado
  this.notificationsPinned = true;
  this.notificationsOpen = true;

  await this.loadNotifications();
  this.cdr.markForCheck();
}

async onNotificationsMouseEnter(): Promise<void> {
  // Solo activar el hover en dispositivos con ratón
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    return;
  }

  if (this.notificationsPinned) return;

  this.notificationsOpen = true;
  await this.loadNotifications();
  this.cdr.markForCheck();
}

onNotificationsMouseLeave(): void {
  // Si se abrió mediante clic, debe permanecer abierto
  if (this.notificationsPinned) return;

  this.notificationsOpen = false;
  this.cdr.markForCheck();
}


  async loadNotifications(): Promise<void> {
    const userId = this.currentUserId;
    if (!userId) {
      this.notifications = [];
      this.unreadNotificationCount = 0;
      return;
    }

    const request = ++this.notificationsRequest;
    this.notificationsLoading = true;
    this.notificationsError = '';
    this.cdr.markForCheck();

    try {
      const [listResult, countResult] = await Promise.all([
        this.supabaseService.client
          .from('notifications')
          .select('id, actor_id, type, is_read, created_at')
          .eq('recipient_id', userId)
          .order('created_at', { ascending: false })
          .limit(40),
        this.supabaseService.client
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('recipient_id', userId)
          .eq('is_read', false)
      ]);

      if (request !== this.notificationsRequest) return;
      if (listResult.error) throw listResult.error;
      if (countResult.error) throw countResult.error;

      const rows = listResult.data ?? [];
      const actorIds = [...new Set(rows.map(item => item.actor_id))];

      let profiles: any[] = [];
      if (actorIds.length) {
        const profileResult = await this.supabaseService.client
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', actorIds);

        if (profileResult.error) throw profileResult.error;
        profiles = profileResult.data ?? [];
      }

      if (request !== this.notificationsRequest) return;

      const profileMap = new Map(profiles.map(profile => [profile.id, profile]));
      this.notifications = rows.map(item => {
        const actor = profileMap.get(item.actor_id);
        return {
          id: item.id,
          actor_id: item.actor_id,
          type: item.type,
          is_read: item.is_read,
          created_at: item.created_at,
          actorName: actor?.display_name || 'Una persona de la comunidad',
          actorUsername: actor?.username || null,
          actorAvatar: actor?.avatar_url || null
        };
      });

      this.unreadNotificationCount = countResult.count ?? 0;
    } catch (error) {
      console.error('Error al cargar las notificaciones:', error);
      this.notificationsError = 'No hemos podido cargar tus notificaciones.';
    } finally {
      if (request === this.notificationsRequest) {
        this.notificationsLoading = false;
        this.cdr.markForCheck();
      }
    }
  }

  async markAllNotificationsAsRead(): Promise<void> {
    if (!this.currentUserId || this.unreadNotificationCount === 0) return;

    const { error } = await this.supabaseService.client
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', this.currentUserId)
      .eq('is_read', false);

    if (error) {
      console.error('Error al marcar notificaciones como leídas:', error);
      this.notificationsError = 'No hemos podido marcar las notificaciones como leídas.';
      return;
    }

    this.notifications = this.notifications.map(item => ({ ...item, is_read: true }));
    this.unreadNotificationCount = 0;
    this.cdr.markForCheck();
  }

  async openNotification(notification: NotificationItem): Promise<void> {
    if (!notification.is_read) {
      const { error } = await this.supabaseService.client
        .from('notifications')
        .update({ is_read: true })
        .eq('id', notification.id)
        .eq('recipient_id', this.currentUserId);

      if (!error) {
        notification.is_read = true;
        this.unreadNotificationCount = Math.max(0, this.unreadNotificationCount - 1);
      } else {
        console.error('Error al marcar la notificación:', error);
      }
    }

    this.closeNotifications();
    void this.router.navigate(['/profile', notification.actor_id]);
    this.cdr.markForCheck();
  }

  formatNotificationDate(value: string): string {
    const date = new Date(value);
    const difference = Math.max(0, Date.now() - date.getTime());
    const minutes = Math.floor(difference / 60000);

    if (minutes < 1) return 'Ahora';
    if (minutes < 60) return `Hace ${minutes} min`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `Hace ${hours} h`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `Hace ${days} d`;

    return date.toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'short'
    });
  }

  openUser(user: PublicUserResult): void {
    this.searchOpen = false;
    const query = this.globalQuery.trim();
    void this.router.navigate(['/profile', user.id], {
      state: { breadcrumbParent: { label: 'Explorar', url: '/explorar', ...(query ? { queryParams: { q: query } } : {}) } },
    });
  }

  viewAllResults(): void {
    const query = this.globalQuery.trim();
    if (!query) return;
    this.searchOpen = false;
    this.globalSearchService.search(query);
    void this.router.navigate(['/buscar'], { queryParams: { q: query } });
  }

  openCatalogItem(item: CommunityCatalogItem): void {
    this.searchOpen = false;
    const query = this.globalQuery.trim();
    void this.router.navigate(['/ficha-comunidad', item.id], {
      state: { breadcrumbParent: { label: 'Resultados de búsqueda', url: '/buscar', queryParams: { q: query } } },
    });
  }

  catalogItemType(item: CommunityCatalogItem): string {
    const labels: Record<string, string> = {
      movie: 'Película', tv: 'Serie', music: 'Música', book: 'Libro',
      skincare: 'Cuidado de la piel', fashion: 'Moda y estilo', travel: 'Viajes', other: 'Otros',
    };
    return labels[item.content_type] ?? 'Contenido';
  }

  async loadUserData(userId?: string | null): Promise<void> {
    this.loadingUser = true;
    this.cdr.markForCheck();
    try {
      let currentUserId = userId;
      if (currentUserId === undefined) {
        const user = await this.supabaseService.getCurrentUser();
        if (!user) { this.resetUserData(); return; }
        currentUserId = user.id;
      }
      if (!currentUserId) { this.resetUserData(); return; }
      this.currentUserId = currentUserId;
      void this.loadNotifications();
      const [allCategories, selectedIds, profile] = await Promise.all([
        this.categoriesService.getActiveCategories(),
        this.preferencesService.getMyPreferences(currentUserId),
        this.profileService.getMyProfile(currentUserId)
      ]);
      this.myCategories = allCategories.filter(category => selectedIds.includes(Number(category.id)));
      this.interestsError = false;
      this.profileName = profile.display_name || 'Mi cuenta';
      this.avatarUrl = profile.avatar_url || null;
    } catch (error) {
      console.error('Error al cargar los datos del usuario:', error);
      this.myCategories = [];
      this.interestsError = true;
    } finally {
      this.loadingUser = false;
      this.cdr.markForCheck();
    }
  }

  /** Reintenta la carga de intereses desde el estado de error de la sidebar. */
  retryInterests(): void {
    void this.loadUserData(this.currentUserId);
  }

  private resetUserData(): void {
    this.currentUserId = null;
    this.notifications = [];
    this.unreadNotificationCount = 0;
    this.notificationsOpen = false;
    this.myCategories = [];
    this.interestsError = false;
    this.profileName = 'Mi cuenta';
    this.avatarUrl = null;
    this.loadingUser = false;
    this.cdr.markForCheck();
  }

  async logout(): Promise<void> {
    if (this.loggingOut) return;
    this.loggingOut = true;
    this.logoutError = '';
    this.cdr.markForCheck();

    try {
      const { error } = await this.supabaseService.client.auth.signOut();
      if (error) {
        this.logoutError = error.message || 'No se pudo cerrar la sesión.';
        return;
      }

      this.cerrarMenu();
      this.searchOpen = false;
      this.notificationsOpen = false;
      this.resetUserData();
      await this.router.navigateByUrl('/auth/login');
    } catch (error: unknown) {
      this.logoutError = error instanceof Error
        ? error.message
        : 'No se pudo cerrar la sesión.';
    } finally {
      this.loggingOut = false;
      this.cdr.markForCheck();
    }
  }

  getCategoryIcon(category: any): string {
    const value = `${category?.slug ?? ''} ${category?.name ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (value.includes('serie') || value.includes('pelicula') || value.includes('cine') || value.includes('film')) {
      return 'film';
    }

    if (value.includes('skincare') || value.includes('belleza') || value.includes('beauty')) {
      return 'star';
    }

    if (value.includes('musica') || value.includes('music')) {
      return 'music';
    }

    if (value.includes('libro') || value.includes('lectura') || value.includes('book')) {
      return 'book-open';
    }

    if (value.includes('moda') || value.includes('estilo') || value.includes('fashion') || value.includes('ropa')) {
      return 'shopping-bag';
    }

    if (value.includes('otro') || value.includes('other') || value.includes('misc')) {
      return 'grid';
    }

    if (value.includes('viaje') || value.includes('travel') || value.includes('turismo') || value.includes('aventura')) {
      return 'map';
    }

    return 'compass';
  }

  getCategoryRoute(category: any): string[] {
  const value = `${category?.slug ?? ''} ${category?.name ?? ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  // Películas y series conservan su componente y su API TMDB.
  if (
    value.includes('serie') ||
    value.includes('pelicula') ||
    value.includes('cine') ||
    value.includes('film')
  ) {
    return ['/peliculas-series'];
  }

  // Libros
  if (
    value.includes('libro') ||
    value.includes('lectura') ||
    value.includes('book')
  ) {
    return ['/catalogo-dinamico', 'libros'];
  }

  // Música
  if (value.includes('musica') || value.includes('music')) {
    return ['/catalogo-dinamico', 'musica'];
  }

  // Skincare
  if (
    value.includes('skincare') ||
    value.includes('cuidado-piel') ||
    value.includes('cuidado de la piel')
  ) {
    return ['/catalogo-dinamico', 'skincare'];
  }

  // Belleza
  if (
    value.includes('belleza') ||
    value.includes('beauty') ||
    value.includes('maquillaje')
  ) {
    return ['/catalogo-dinamico', 'belleza'];
  }

  // Si todavía no hay un catálogo específico para la categoría,
  // abrimos el catálogo dinámico con su slug.
  return ['/catalogo-dinamico', category?.slug || 'libros'];
}

  isCategoryActive(category: any): boolean {
    const tree = this.router.parseUrl(this.router.url);
    const segments = tree.root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    let activePath: string | null = null;

    if (segments[0] === 'catalogo-dinamico' && segments[1]) {
      activePath = this.categoryPathFromValue(segments[1]) ?? `/catalogo-dinamico/${segments[1]}`;
    } else if (segments[0] === 'peliculas-series' && segments[1] === 'anadir') {
      activePath = this.categoryPathFromValue(tree.queryParams['category']);
    } else if (segments[0] === 'peliculas-series') {
      activePath = '/peliculas-series';
    } else if (segments[0] === 'ficha-comunidad' && segments[2] === 'editar') {
      activePath = this.categoryPathFromValue(tree.queryParams['category']) ?? this.activeDetailCategoryPath;
    } else if (segments[0] === 'ficha-comunidad') {
      activePath = this.activeDetailCategoryPath;
    } else if (segments[0] === 'contenido' && /^(movie|tv)$/i.test(segments[1] ?? '')) {
      activePath = '/peliculas-series';
    }

    if (!activePath) return false;
    const categoryRoute = this.router.serializeUrl(
      this.router.createUrlTree(this.getCategoryRoute(category)),
    ).split('?')[0];
    const categorySlug = categoryRoute.split('/').filter(Boolean).at(-1);
    const categoryPath = categorySlug
      ? this.categoryPathFromValue(categorySlug) ?? categoryRoute
      : categoryRoute;
    return categoryPath === activePath;
  }

  isExploreNavActive(): boolean {
    const segments = this.router.parseUrl(this.router.url).root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    return segments[0] === 'explorar';
  }

  isCommunityNavActive(): boolean {
    const segments = this.router.parseUrl(this.router.url).root.children['primary']?.segments.map((segment) => segment.path) ?? [];
    return segments[0] === 'comunidad' || segments[0] === 'comunidades';
  }

  private async syncActiveDetailCategory(url: string): Promise<void> {
    const request = ++this.activeDetailCategoryRequest;
    const segments = this.router.parseUrl(url).root.children['primary']?.segments.map(segment => segment.path) ?? [];
    if (segments[0] !== 'ficha-comunidad' || !segments[1] || segments[2] === 'editar') {
      this.activeDetailCategoryPath = null;
      this.cdr.markForCheck();
      return;
    }
    this.activeDetailCategoryPath = null;
    try {
      const item = await this.communityCatalogService.getById(segments[1]);
      if (request !== this.activeDetailCategoryRequest) return;
      this.activeDetailCategoryPath = item ? this.categoryPathFromValue(item.category_slug) : null;
      this.cdr.markForCheck();
    } catch (error) {
      if (request === this.activeDetailCategoryRequest) console.error('No se pudo determinar la categoría de la ficha:', error);
    }
  }

  private categoryPathFromValue(value: unknown): string | null {
    if (typeof value !== 'string' || !value.trim()) return null;
    const normalized = value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (/movie|film|pelicula|serie|television|^tv$|cine|anime|variety/.test(normalized)) {
      return '/peliculas-series';
    }
    if (/book|libro|lectura/.test(normalized)) return '/catalogo-dinamico/libros';
    if (/music|musica/.test(normalized)) return '/catalogo-dinamico/musica';
    if (/skincare|cuidado.?piel/.test(normalized)) return '/catalogo-dinamico/skincare';
    if (/beauty|belleza|maquillaje/.test(normalized)) return '/catalogo-dinamico/belleza';
    if (/fashion|moda|estilo|ropa/.test(normalized)) return '/catalogo-dinamico/moda-estilo';
    if (/travel|viaje|turismo|aventura/.test(normalized)) return '/catalogo-dinamico/viajes';
    if (/other|otro|misc/.test(normalized)) return '/catalogo-dinamico/otros';

    return `/catalogo-dinamico/${normalized}`;
  }

  private loadThemePreference(): void {
    try {
      const savedTheme = localStorage.getItem('byeolbox-theme');
      this.themeMode = savedTheme === 'dark' ? 'dark' : 'light';
    } catch {
      this.themeMode = 'light';
    }
  }

  toggleTheme(): void {
    this.themeMode = this.themeMode === 'dark' ? 'light' : 'dark';

    try {
      localStorage.setItem('byeolbox-theme', this.themeMode);
    } catch {
      // Si el almacenamiento está bloqueado, el tema sigue funcionando durante esta sesión.
    }
  }

  private updatePageTitle(url: string): void {
    let newTitle = 'Byeolbox';

    if (url.includes('/home') || url === '/') {
      newTitle = 'Inicio | Byeolbox';
    } else if (url.includes('/explorar') || url.includes('/comunidad')) {
      newTitle = 'Explorar | Byeolbox';
    } else if (url.includes('/favoritos')) {
      newTitle = 'Favoritos | Byeolbox';
    } else if (url.includes('/profile')) {
      newTitle = 'Perfil | Byeolbox';
    } else if (url.includes('/peliculas-series') || url.includes('/catalogo-dinamico')) {
      newTitle = 'Catálogo | Byeolbox';
    } else if (url.includes('/buscar')) {
      newTitle = 'Buscar | Byeolbox';
    } else if (url.includes('/listas')) {
      newTitle = 'Listas | Byeolbox';
    }

    this.pageTitle = newTitle;
    this.cdr.markForCheck();
  }

  cerrarMenu(): void { this.menuOpen = false; }
  alternarMenu(): void { this.menuOpen = !this.menuOpen; }
}


