import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommunityCatalogItem, CommunityCatalogService } from '../../services/community-catalog.service';
import { TmdbService } from '../../services/tmdb.service';
import { SupabaseService } from '../../services/supabase.service';
import { ListsService, UserList } from '../../services/lists.service';
import { FavoritesService } from '../../services/favorites.service';
import { ContentReference } from '../../services/reviews.service';
import { ProfileService, UserProfile } from '../../services/profile.service';
import { CategoriesService } from '../../services/categories.service';
import { ClubsService, Club } from '../../services/clubs.service';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';
import { ContentDetailLayout } from '../../layout/content-detail-layout/content-detail-layout';
import { FormsModule } from '@angular/forms';

interface Review {
  id: string; user_id: string; rating: number; review_text: string | null;
  created_at: string; profile?: UserProfile | null;
}

@Component({
  selector: 'app-ficha-comunidad',
  standalone: true,
  imports: [CommonModule, RouterLink, FormsModule, ContentDetailLayout],
  templateUrl: './ficha-comunidad.html',
  styleUrl: './ficha-comunidad.css'
})
export class FichaComunidad implements OnInit {
  item: CommunityCatalogItem | null = null;
  loading = true;
  error = '';
  reviews: Review[] = [];
  myReview: Review | null = null;
  rating = 0;
  reviewText = '';
  currentUserId: string | null = null;
  favorite = false;
  lists: UserList[] = [];
  selectedListId = '';
  newListName = '';
  clubs: Club[] = [];
  categoryName = '';
  actionMessage = '';
  actionError = '';
  busy = false;
  favoriteLoading = false;
  addingLoading = false;
  reviewsError = '';
  listsError = '';
  related: CommunityCatalogItem[] = [];
  socialLoading = false;
  discoveryLoading = false;
  private discoveryLoaded = false;
  private loadRequest = 0;
  private navigationNotice = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private community: CommunityCatalogService,
    public tmdb: TmdbService,
    private changeDetector: ChangeDetectorRef,
    private destroyRef: DestroyRef,
    private supabase: SupabaseService,
    private listsService: ListsService,
    private favorites: FavoritesService,
    private profiles: ProfileService,
    private categories: CategoriesService,
    private clubsService: ClubsService,
    private breadcrumbs: BreadcrumbsService,
  ) {}

  ngOnInit(): void {
    const state = this.router.getCurrentNavigation()?.extras.state;
    this.navigationNotice = typeof state?.['catalogNotice'] === 'string' ? state['catalogNotice'] : '';
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(params => {
      void this.loadItem(params.get('id'));
    });
  }

  private async loadItem(id: string | null): Promise<void> {
    const request = ++this.loadRequest;
    this.breadcrumbs.setContext({
      routePath: this.router.url.split('?')[0],
      parents: [{ label: 'Explorar', url: '/explorar' }],
      currentLabel: 'Detalle de contenido',
    });
    this.item = null;
    this.error = '';
    this.loading = true;
    this.socialLoading = false;
    this.discoveryLoading = false;
    this.discoveryLoaded = false;
    this.busy = false;
    this.favoriteLoading = false;
    this.addingLoading = false;
    this.reviewsError = '';
    this.listsError = '';
    this.rating = 0;
    this.reviewText = '';
    this.actionMessage = '';
    this.actionError = '';
    this.selectedListId = '';
    this.newListName = '';
    this.reviews = [];
    this.myReview = null;
    this.favorite = false;
    this.lists = [];
    this.clubs = [];
    this.related = [];
    this.categoryName = '';
    this.changeDetector.markForCheck();
    if (!id) {
      this.error = 'No se ha indicado qué ficha quieres ver.';
      this.loading = false;
      this.changeDetector.markForCheck();
      return;
    }
    try {
      const item = await this.community.getById(id);
      if (request !== this.loadRequest) return;
      this.item = item;
      if (!item) this.error = 'No hemos encontrado esa ficha comunitaria.';
      else {
        const category = this.breadcrumbs.category(item.category_slug || item.content_type);
        this.breadcrumbs.setContext({
          routePath: this.router.url.split('?')[0],
          parents: [category],
          currentLabel: item.title,
        });
        this.actionMessage = this.navigationNotice;
        this.navigationNotice = '';
        this.loading = false;
        this.changeDetector.markForCheck();
        void this.loadSocial(item, request);
      }
    } catch {
      if (request !== this.loadRequest) return;
      this.error = 'No se ha podido cargar la ficha. Inténtalo de nuevo.';
    } finally {
      if (request === this.loadRequest) {
        this.loading = false;
        this.changeDetector.markForCheck();
      }
    }
  }

  get reference(): ContentReference {
    return { source: 'community', type: this.item?.content_type ?? '', id: this.item?.id ?? '' };
  }
  get average(): number {
    return this.reviews.length ? this.reviews.reduce((n, r) => n + Number(r.rating), 0) / this.reviews.length : 0;
  }
  get categoryLabel(): string {
    const slug = this.item?.category_slug || this.item?.content_type || '';
    const fallback: Record<string, string> = {
      movie: 'Películas', tv: 'Series', book: 'Libros', music: 'Música',
      skincare: 'Skincare y belleza', fashion: 'Moda y estilo', travel: 'Viajes',
      other: 'Otros contenidos', movies: 'Películas y series', books: 'Libros',
      beauty: 'Skincare y belleza', fashion_style: 'Moda y estilo',
    };
    return this.categoryName || fallback[slug] || 'Otros contenidos';
  }

  contentTypeLabel(contentType: string): string {
    const labels: Record<string, string> = {
      movie: 'Película', tv: 'Serie', book: 'Libro', music: 'Música',
      skincare: 'Skincare', fashion: 'Moda', travel: 'Viajes', other: 'Otros contenidos',
    };
    return labels[contentType] ?? 'Otros contenidos';
  }
  get isOwner(): boolean {
    return !!this.currentUserId && !!this.item?.created_by && this.item.created_by === this.currentUserId;
  }
  get overviewSummary(): string {
    const text = this.item?.overview?.replace(/\s+/g, ' ').trim() ?? '';
    if (!text) return 'Una ficha para descubrir y compartir con la comunidad.';
    const sentenceEnd = text.search(/[.!?](?:\s|$)/);
    const firstSentence = sentenceEnd >= 0 ? text.slice(0, sentenceEnd + 1) : text;
    return firstSentence.length <= 220 ? firstSentence : `${firstSentence.slice(0, 217).trimEnd()}…`;
  }
  get heroByline(): { label: string; value: string } | null {
    const d = this.item?.details ?? {};
    const candidates: Record<string, Array<[string, string]>> = {
      movie: [['director', 'Dirección']], tv: [['creators', 'Creación'], ['director', 'Dirección']],
      book: [['author', 'Autor/a']], music: [['artist', 'Artista']],
      skincare: [['brand', 'Marca']], fashion: [['brand', 'Marca']],
      travel: [['destination', 'Destino']], other: [['creator', 'Creador/a']],
    };
    for (const [key, label] of candidates[this.item?.content_type ?? ''] ?? []) {
      const value = d[key];
      if (typeof value === 'string' && value.trim()) return { label, value: value.trim() };
    }
    return null;
  }
  get detailPairs(): Array<{label: string; value: string}> {
    const d = this.item?.details ?? {};
    const labels: Record<string, string> = {
      director: 'Dirección', duration: 'Duración', cast: 'Reparto', seasons: 'Temporadas', episodes: 'Episodios',
      status: 'Estado', language: 'Idioma', originalLanguage: 'Idioma original', creators: 'Creación',
      author: 'Autoría', pages: 'Páginas', publisher: 'Editorial', isbn: 'ISBN', artist: 'Artista', album: 'Álbum',
      releaseKind: 'Formato', releaseDate: 'Lanzamiento', trackCount: 'Canciones', label: 'Sello', brand: 'Marca',
      productType: 'Tipo de producto', skinTypes: 'Tipos de piel', ingredients: 'Ingredientes', features: 'Características', size: 'Tamaño',
      price: 'Precio', category: 'Categoría', genre: 'Género', itemType: 'Tipo de artículo', style: 'Estilo',
      color: 'Color', materials: 'Materiales', sizes: 'Tallas', destination: 'Destino', city: 'Ciudad', country: 'País', location: 'Ubicación',
      placeType: 'Tipo de lugar', experienceType: 'Tipo de experiencia', specialties: 'Especialidades',
      technique: 'Técnica', discipline: 'Disciplina', creator: 'Creador/a', date: 'Fecha', reference: 'Referencia'
    };
    const categoryFields: Record<string, string[]> = {
      movie: ['director', 'duration', 'cast', 'status', 'country', 'language', 'originalLanguage', 'releaseDate', 'creators'],
      tv: ['director', 'cast', 'seasons', 'episodes', 'status', 'country', 'language', 'originalLanguage', 'releaseDate', 'creators'],
      book: ['author', 'pages', 'publisher', 'isbn', 'genre', 'language'],
      music: ['artist', 'album', 'releaseKind', 'releaseDate', 'duration', 'trackCount', 'label', 'genre'],
      skincare: ['brand', 'productType', 'skinTypes', 'ingredients', 'features', 'category', 'size', 'price', 'country'],
      fashion: ['brand', 'itemType', 'materials', 'sizes', 'category', 'style', 'color', 'price'],
      travel: ['destination', 'city', 'country', 'location', 'category', 'placeType', 'experienceType'],
    };
    const allowed = categoryFields[this.item?.content_type ?? '']
      ? new Set(categoryFields[this.item?.content_type ?? ''])
      : null;
    return Object.entries(d).filter(([key, value]) => {
      if (key === this.heroBylineKey) return false;
      if (allowed && !allowed.has(key)) return false;
      if (key === 'country' && this.item?.country) return false;
      if (key === 'genre' && this.item?.genres.length) return false;
      if (value === null || value === undefined || value === '') return false;
      if (typeof value === 'string' && !value.trim()) return false;
      if (Array.isArray(value) && !value.length) return false;
      return true;
    }).map(([key,v]) => ({
      label: labels[key] ?? key, value: Array.isArray(v) ? v.join(', ') : String(v)
    }));
  }
  private get heroBylineKey(): string | null {
    const candidates: Record<string, string[]> = {
      movie: ['director'], tv: ['creators', 'director'], book: ['author'], music: ['artist'],
      skincare: ['brand'], fashion: ['brand'], travel: ['destination'], other: ['creator'],
    };
    const details = this.item?.details ?? {};
    return (candidates[this.item?.content_type ?? ''] ?? []).find((key) => typeof details[key] === 'string' && !!String(details[key]).trim()) ?? null;
  }

  private syncMyReview(): void {
    this.myReview = this.reviews.find(r => r.user_id === this.currentUserId) ?? null;
    if (this.myReview) { this.rating = Number(this.myReview.rating); this.reviewText = this.myReview.review_text ?? ''; }
  }

  private reviewsQuery(item: CommunityCatalogItem) {
    return this.supabase.client.from('content_reviews').select('id,user_id,rating,review_text,created_at')
      .eq('content_source','community').eq('content_type',item.content_type).eq('content_id',item.id)
      .order('created_at',{ascending:false});
  }

  private async enrichReviewProfiles(request: number): Promise<void> {
    const ids = [...new Set(this.reviews.map(r => r.user_id))];
    try {
      const users = ids.length ? await this.profiles.getPublicProfiles(ids) : [];
      if (request !== this.loadRequest) return;
      const byId = new Map(users.map(p => [p.id,p]));
      this.reviews = this.reviews.map(r => ({...r, profile: byId.get(r.user_id) ?? null}));
    } catch (e) {
      if (request !== this.loadRequest) return;
      console.error('Error cargando perfiles de reseñas:', e);
      this.reviews = this.reviews.map(r => ({...r, profile: r.profile ?? null}));
    }
    this.changeDetector.markForCheck();
  }

  async refreshReviewsOnly(item: CommunityCatalogItem, request = this.loadRequest): Promise<void> {
    this.socialLoading = true;
    this.changeDetector.markForCheck();
    try {
      const reviews = await this.reviewsQuery(item);
      if (request !== this.loadRequest) return;
      if (reviews.error) throw reviews.error;
      this.reviews = (reviews.data ?? []) as Review[];
      this.syncMyReview();
    } finally {
      if (request === this.loadRequest) {
        this.socialLoading = false;
        this.changeDetector.markForCheck();
      }
    }
    if (request === this.loadRequest) await this.enrichReviewProfiles(request);
  }

  private async loadSocial(item: CommunityCatalogItem, request = this.loadRequest): Promise<void> {
    this.socialLoading = true;
    this.reviewsError = '';
    this.listsError = '';
    this.changeDetector.markForCheck();
    let reviewsLoaded = false;
    let anyFailed = false;
    try {
      const user = await this.supabase.getCurrentUser();
      if (request !== this.loadRequest) return;
      this.currentUserId = user?.id ?? null;
      const ref: ContentReference = { source: 'community', type: item.content_type, id: item.id };
      const [reviewsResult, favResult, listsResult] = await Promise.allSettled([
        this.reviewsQuery(item),
        this.currentUserId ? this.favorites.isFavorite(ref, this.currentUserId) : Promise.resolve(false),
        this.currentUserId ? this.listsService.getMyLists(this.currentUserId) : Promise.resolve([] as UserList[]),
      ]);
      if (request !== this.loadRequest) return;
      if (reviewsResult.status === 'fulfilled' && !reviewsResult.value.error) {
        this.reviews = (reviewsResult.value.data ?? []) as Review[];
        this.reviewsError = '';
        this.syncMyReview();
        reviewsLoaded = true;
      } else {
        anyFailed = true;
        this.reviewsError = 'No se han podido cargar las reseñas.';
        if (reviewsResult.status === 'rejected') console.error('Error cargando las reseñas:', reviewsResult.reason);
        else console.error('Error cargando las reseñas:', reviewsResult.value.error);
      }
      if (favResult.status === 'fulfilled') {
        this.favorite = favResult.value;
      } else {
        anyFailed = true;
        console.error('Error cargando favorito:', favResult.reason);
      }
      if (listsResult.status === 'fulfilled') {
        this.lists = listsResult.value; this.selectedListId = listsResult.value[0]?.id ?? '';
        this.listsError = '';
      } else {
        anyFailed = true;
        this.listsError = 'No se han podido cargar tus listas.';
        console.error('Error cargando listas:', listsResult.reason);
      }
      if (anyFailed) this.actionError = 'Algunas secciones no se han podido cargar.';
    } catch (e) {
      if (request !== this.loadRequest) return;
      console.error('Error cargando contenido social:', e); this.actionError = 'Algunas secciones no se han podido cargar.';
    } finally {
      if (request === this.loadRequest) {
        this.socialLoading = false;
        this.changeDetector.markForCheck();
      }
    }
    if (reviewsLoaded && request === this.loadRequest) void this.enrichReviewProfiles(request);
    if (request === this.loadRequest && !this.discoveryLoaded && !this.discoveryLoading) {
      void this.loadDiscovery(item, request);
    }
  }

  private async loadDiscovery(item: CommunityCatalogItem, request = this.loadRequest): Promise<void> {
    if (this.discoveryLoaded || this.discoveryLoading) return;
    this.discoveryLoading = true;
    this.changeDetector.markForCheck();
    try {
      const [categories, clubs, catalog] = await Promise.all([
        this.categories.getActiveCategories(),
        this.clubsService.getPublicClubs(this.currentUserId),
        this.community.list(item.content_type as any)
      ]);
      if (request !== this.loadRequest) return;
      this.categoryName = categories.find(c => c.slug === item.category_slug)?.name ?? item.category_slug;
      const categoryId = categories.find(c => c.slug === item.category_slug)?.id;
      this.clubs = clubs.filter(c => c.category_id === categoryId);
      this.related = catalog.filter(x => x.id !== item.id).slice(0,6);
      this.discoveryLoaded = true;
    } catch (e) {
      if (request !== this.loadRequest) return;
      console.error('Error cargando descubrimiento:', e); this.actionError = 'Algunas secciones no se han podido cargar.';
    } finally {
      if (request === this.loadRequest) {
        this.discoveryLoading = false;
        this.changeDetector.markForCheck();
      }
    }
  }
  async saveReview(): Promise<void> {
    const request = this.loadRequest;
    const item = this.item;
    const userId = this.currentUserId;
    if (!userId || !item) { this.actionError = 'Inicia sesión para publicar una reseña.'; return; }
    if (this.rating < 1 || this.rating > 5) { this.actionError = 'Selecciona una puntuación entre 1 y 5.'; return; }
    this.busy = true; this.actionError = ''; this.actionMessage = '';
    try {
      const { error } = await this.supabase.client.from('content_reviews').upsert({
        user_id: userId, content_source:'community', content_type:item.content_type,
        content_id:item.id, rating:this.rating, review_text:this.reviewText.trim() || null,
        updated_at:new Date().toISOString()
      }, {onConflict:'user_id,content_source,content_type,content_id'});
      if (error) throw error;
    } catch {
      if (request === this.loadRequest) {
        this.actionError = 'No se ha podido guardar la reseña.';
        this.busy = false; this.changeDetector.markForCheck();
      }
      return;
    }
    if (request !== this.loadRequest) return;
    try {
      await this.refreshReviewsOnly(item, request);
    } catch (e) {
      // The upsert already succeeded; only the refresh failed.
      console.error('Reseña guardada, pero no se ha podido recargar la lista:', e);
    }
    if (request !== this.loadRequest) return;
    this.actionMessage = 'Tu reseña se ha guardado.';
    this.busy = false; this.changeDetector.markForCheck();
  }
  async deleteReview(): Promise<void> {
    // Confirm deletion before proceeding
    if (!window.confirm('¿Estás seguro de que quieres eliminar esta reseña? Esta acción no se puede deshacer.')) {
      return;
    }

    if (!this.myReview || !this.currentUserId || !this.item) return;
    const request = this.loadRequest;
    this.actionError = ''; this.actionMessage = '';
    try {
      const {error} = await this.supabase.client.from('content_reviews').delete().eq('id',this.myReview.id).eq('user_id',this.currentUserId);
      if (error) throw error;
      if (request !== this.loadRequest) return;
      await this.refreshReviewsOnly(this.item, request);
      if (request !== this.loadRequest) return;
      this.actionMessage = 'Reseña eliminada.';
    } catch { if (request === this.loadRequest) this.actionError = 'No se ha podido eliminar la reseña.'; }
    this.changeDetector.markForCheck();
  }

  // Elimina la ficha actual si el usuario es el creador
  async deleteMyFicha(): Promise<void> {
    if (!this.currentUserId || !this.item || this.item.created_by !== this.currentUserId) return;
    if (!window.confirm('¿Estás seguro de que quieres eliminar esta ficha? Esta acción no se puede deshacer.')) {
      return;
    }

    const request = this.loadRequest;
    this.actionError = ''; this.actionMessage = '';
    try {
      // Eliminar de la tabla principal
      const {error} = await this.supabase.client.from('community_catalog_items').delete().eq('id', this.item!.id).eq('created_by', this.currentUserId);
      if (error) throw error;
      // También eliminar imágenes del bucket de almacenamiento
      await this.supabase.client.storage.from('community-posters').remove([this.item!.id + '.jpg']);
      // Actualizar la UI
      if (request === this.loadRequest) {
        this.item = null;
        this.actionMessage = 'Ficha eliminada.';
      }
    } catch { if (request === this.loadRequest) this.actionError = 'No se ha podido eliminar la ficha.'; }
    this.changeDetector.markForCheck();
  }
  async toggleFavorite(): Promise<void> {
    if (this.favoriteLoading) return;
    const request = this.loadRequest;
    const target = !this.favorite;
    const reference: ContentReference = { ...this.reference };
    this.favoriteLoading = true; this.actionError = ''; this.actionMessage = '';
    this.changeDetector.markForCheck();
    try {
      if (!target) await this.favorites.removeFavorite(reference);
      else await this.favorites.addFavorite(reference);
      if (request !== this.loadRequest) return;
      this.favorite = target; this.actionMessage = this.favorite ? 'Añadido a tus favoritos.' : 'Quitado de favoritos.';
    } catch {
      if (request === this.loadRequest) this.actionError = 'Inicia sesión para gestionar tus favoritos.';
    } finally {
      if (request === this.loadRequest) { this.favoriteLoading = false; this.changeDetector.markForCheck(); }
    }
  }
  async addToList(): Promise<void> {
    if (this.addingLoading || !this.selectedListId) return;
    const request = this.loadRequest;
    const listId = this.selectedListId;
    const reference: ContentReference = { ...this.reference };
    this.addingLoading = true; this.actionError = ''; this.actionMessage = '';
    this.changeDetector.markForCheck();
    try {
      await this.listsService.addItem(listId, reference);
      if (request !== this.loadRequest) return;
      this.actionMessage = 'Añadido a tu lista.';
    } catch { if (request === this.loadRequest) this.actionError = 'No se ha podido añadir a la lista.'; }
    finally { if (request === this.loadRequest) { this.addingLoading = false; this.changeDetector.markForCheck(); } }
  }
  async createList(): Promise<void> {
    if (this.addingLoading) return;
    const request = this.loadRequest;
    const name = this.newListName;
    this.addingLoading = true; this.actionError = ''; this.actionMessage = '';
    this.changeDetector.markForCheck();
    try {
      const created = await this.listsService.createList({name, isPublic:false});
      if (request !== this.loadRequest) return;
      this.lists = [created,...this.lists]; this.selectedListId = created.id; this.newListName = '';
      // Hand over to addToList(), which sets its own addingLoading guard.
      this.addingLoading = false;
      await this.addToList();
    } catch { if (request === this.loadRequest) this.actionError = 'No se ha podido crear la lista.'; }
    finally { if (request === this.loadRequest) { this.addingLoading = false; this.changeDetector.markForCheck(); } }
  }
  author(review: Review): string { return review.profile?.display_name || review.profile?.username || 'Miembro de Byeolbox'; }
  date(value: string): string { return new Date(value).toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'}); }
}
