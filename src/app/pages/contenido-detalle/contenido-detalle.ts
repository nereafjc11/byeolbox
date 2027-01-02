
import {
  Component,
  OnDestroy,
  OnInit,
  ChangeDetectorRef
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { TmdbService } from '../../services/tmdb.service';
import { SupabaseService } from '../../services/supabase.service';
import { ListsService, UserList } from '../../services/lists.service';
import { ProfileService, UserProfile } from '../../services/profile.service';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';
import { ContentDetailLayout } from '../../layout/content-detail-layout/content-detail-layout';

interface Review {
  id: string;
  user_id: string;
  rating: number;
  review_text: string | null;
  created_at: string;
  profile?: UserProfile | null;
}

@Component({
  selector: 'app-contenido-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ContentDetailLayout],
  templateUrl: './contenido-detalle.html',
  styleUrl: './contenido-detalle.css'
})
export class ContenidoDetalle implements OnInit, OnDestroy {

  type: 'movie' | 'tv' = 'movie';
  contentId = '';

  content: any = null;
  reviews: Review[] = [];
  myLists: UserList[] = [];

  currentUserId: string | null = null;
  myReview: Review | null = null;

  rating = 0;
  reviewText = '';

  isFavorite = false;
  selectedListId = '';
  listMenuOpen = false;
  readonly createListOption = '__create_new_list__';

  loading = true;
  reviewsLoading = false;
  listsLoading = false;
  savingReview = false;
  favoriteLoading = false;
  addingToList = false;
  creatingList = false;

  newListName = '';

  error = '';
  notice = '';
  listsError = '';
  reviewsError = '';

  private routeSubscription?: Subscription;
  private loadRequest = 0;

  constructor(
    public tmdb: TmdbService,
    private supabase: SupabaseService,
    private listsService: ListsService,
    private profileService: ProfileService,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private breadcrumbs: BreadcrumbsService,
    private router: Router,
  ) {}

  private refreshView(): void {
    this.cdr.markForCheck();
  }

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe(params => {
      const type = params.get('type');
      const id = params.get('id');

      if (
        (type !== 'movie' && type !== 'tv') ||
        !id ||
        !/^\d+$/.test(id)
      ) {
        this.loadRequest++;
        this.content = null;
        this.reviewsError = '';
        this.error = 'La dirección de esta película o serie no es válida.';
        this.loading = false;
        this.reviewsLoading = false;
        this.listsLoading = false;
        this.refreshView();
        return;
      }

      this.type = type;
      this.contentId = id;
      this.breadcrumbs.setContext({
        routePath: this.router.url.split('?')[0],
        parents: [this.breadcrumbs.category(type)],
        currentLabel: type === 'tv' ? 'Detalle de serie' : 'Detalle de película',
      });

      this.content = null;
      this.reviews = [];
      this.myLists = [];
      this.myReview = null;

      this.rating = 0;
      this.reviewText = '';

      this.isFavorite = false;
      this.selectedListId = '';
      this.listMenuOpen = false;

      this.error = '';
      this.notice = '';
      this.listsError = '';
      this.reviewsError = '';
      this.savingReview = false;
      this.favoriteLoading = false;
      this.addingToList = false;
      this.creatingList = false;
      this.newListName = '';

      this.loading = true;
      this.reviewsLoading = true;
      this.listsLoading = true;
      this.refreshView();

      void this.loadContent();
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();
  }

  async loadContent(): Promise<void> {
    const request = ++this.loadRequest;
    this.loading = true;
    this.reviewsLoading = true;
    this.listsLoading = true;
    this.error = '';
    this.notice = '';
    this.listsError = '';
    this.reviewsError = '';

    this.refreshView();

    try {
      const user = await this.supabase.getCurrentUser();
      if (request !== this.loadRequest) return;

      if (!user) {
        throw new Error('Inicia sesión para consultar esta ficha.');
      }

      this.currentUserId = user.id;
      const userId = user.id;
      const contentId = this.contentId;
      const type = this.type;

      // Start everything in parallel; only TMDB gates `loading`.
      void this.loadMyLists(userId, request);

      void (async () => {
        try {
          const { data, error } = await this.supabase.client
            .from('content_reviews')
            .select('id, user_id, rating, review_text, created_at')
            .eq('content_source', 'tmdb')
            .eq('content_type', type)
            .eq('content_id', contentId)
            .order('created_at', { ascending: false });
          if (request !== this.loadRequest) return;
          if (error) throw error;
          this.reviews = (data ?? []) as Review[];
          this.reviewsError = '';
          this.syncMyReview();
          this.reviewsLoading = false;
          this.refreshView();
          void this.loadReviewProfiles(request);
        } catch (error: any) {
          if (request !== this.loadRequest) return;
          console.error('Error cargando las reseñas:', error);
          this.reviewsError = error?.message || 'No hemos podido cargar las reseñas.';
          this.reviewsLoading = false;
          this.refreshView();
        }
      })();

      void (async () => {
        try {
          const { data, error } = await this.supabase.client
            .from('content_favorites')
            .select('id')
            .eq('user_id', userId)
            .eq('content_source', 'tmdb')
            .eq('content_type', type)
            .eq('content_id', contentId)
            .maybeSingle();
          if (request !== this.loadRequest) return;
          if (error) throw error;
          this.isFavorite = !!data;
          this.refreshView();
        } catch (error: any) {
          if (request !== this.loadRequest) return;
          console.error('Error comprobando favoritos:', error);
          this.error = error?.message || 'No hemos podido comprobar tus favoritos.';
          this.refreshView();
        }
      })();

      const content = await this.tmdb.getDetails(Number(contentId), type);
      if (request !== this.loadRequest) return;

      if (!content) {
        throw new Error('No hemos encontrado esta película o serie en TMDB.');
      }

      this.content = content;
      this.breadcrumbs.setContext({
        routePath: this.router.url.split('?')[0],
        parents: [this.breadcrumbs.category(type)],
        currentLabel: content.title || content.name || (type === 'tv' ? 'Detalle de serie' : 'Detalle de película'),
      });

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error cargando el detalle:', error);

      this.error =
        error?.message || 'No hemos podido cargar esta ficha.';

    } finally {
      if (request === this.loadRequest) {
        this.loading = false;
        this.refreshView();
      }
    }
  }

  private syncMyReview(): void {
    this.myReview =
      this.reviews.find(review => review.user_id === this.currentUserId) ?? null;
    if (this.myReview) {
      this.rating = Number(this.myReview.rating);
      this.reviewText = this.myReview.review_text ?? '';
    }
  }

  /**
   * Recupera los perfiles de todas las personas que han valorado este contenido
   * en una sola consulta, evitando hacer una petición por cada reseña.
   */
  private async loadReviewProfiles(request = this.loadRequest): Promise<void> {
    const userIds = [...new Set(this.reviews.map(review => review.user_id))];

    if (!userIds.length) {
      if (request !== this.loadRequest) return;
      this.reviews = this.reviews.map(review => ({ ...review, profile: null }));
      this.refreshView();
      return;
    }

    try {
      const profiles = await this.profileService.getPublicProfiles(userIds);
      if (request !== this.loadRequest) return;
      const profilesById = new Map(profiles.map(profile => [profile.id, profile]));

      this.reviews = this.reviews.map(review => ({
        ...review,
        profile: profilesById.get(review.user_id) ?? null
      }));
      this.refreshView();
    } catch (error) {
      if (request !== this.loadRequest) return;
      // Si falla la consulta de perfiles, las reseñas siguen mostrándose.
      console.error('No se pudieron recuperar los perfiles de las reseñas:', error);
      this.reviews = this.reviews.map(review => ({ ...review, profile: null }));
      this.refreshView();
    }
  }

  getReviewAuthor(review: Review): string {
    return review.profile?.display_name?.trim()
      || review.profile?.username?.trim()
      || 'Miembro de Byeolbox';
  }

  getReviewInitials(review: Review): string {
    const name = this.getReviewAuthor(review);
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(part => part.charAt(0).toUpperCase())
      .join('') || 'A';
  }

  async loadMyLists(userId?: string, request = this.loadRequest): Promise<void> {
    this.listsLoading = true;
    this.listsError = '';
    this.refreshView();

    try {
      const lists = await this.listsService.getMyLists(userId);
      if (request !== this.loadRequest) return;

      this.myLists = lists;

      if (
        !this.selectedListId ||
        !this.myLists.some(list => list.id === this.selectedListId)
      ) {
        this.selectedListId = this.myLists[0]?.id ?? '';
      }

      console.log('Listas recuperadas:', this.myLists.length);

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error recuperando las listas:', error);

      this.myLists = [];
      this.selectedListId = '';
      this.listsError =
        error?.message || 'No se han podido cargar tus listas.';

    } finally {
      if (request === this.loadRequest) {
        this.listsLoading = false;
        this.refreshView();
      }
    }
  }

  get title(): string {
    return this.content?.title || this.content?.name || 'Sin título';
  }

  get originalTitle(): string {
    return this.content?.original_title ||
      this.content?.original_name ||
      '';
  }

  get overviewSummary(): string {
    const text = String(this.content?.overview ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return 'TodavÃ­a no hay una sinopsis disponible.';
    const sentenceEnd = text.search(/[.!?](?:\s|$)/);
    const firstSentence = sentenceEnd >= 0 ? text.slice(0, sentenceEnd + 1) : text;
    return firstSentence.length <= 230 ? firstSentence : `${firstSentence.slice(0, 227).trimEnd()}…`;
  }

  get releaseDate(): string {
    return this.content?.release_date ||
      this.content?.first_air_date ||
      '';
  }

  get year(): string {
    return this.releaseDate
      ? this.releaseDate.slice(0, 4)
      : '';
  }

  get genres(): string[] {
    return (this.content?.genres ?? [])
      .map((genre: any) => genre.name)
      .filter(Boolean);
  }

  get averageRating(): number {
    if (!this.reviews.length) return 0;

    const total = this.reviews.reduce(
      (sum, review) => sum + Number(review.rating),
      0
    );

    return total / this.reviews.length;
  }

  get posterUrl(): string {
    return this.tmdb.getPoster(
      this.content?.poster_path ?? null,
      'w500'
    );
  }

  get backdropUrl(): string {
    return this.tmdb.getBackdrop(
      this.content?.backdrop_path ?? null
    );
  }

  get duration(): string {
    if (this.type === 'movie') {
      const minutes = this.content?.runtime;

      if (!minutes) return '';

      const hours = Math.floor(minutes / 60);
      const remaining = minutes % 60;

      return hours
        ? `${hours} h ${remaining} min`
        : `${remaining} min`;
    }

    const episodes = this.content?.episode_run_time ?? [];

    return episodes.length
      ? `${episodes[0]} min por episodio`
      : '';
  }

  localizeStatus(status: string): string {
    const labels: Record<string, string> = {
      Released: 'Estrenada',
      'Post Production': 'Posproducción',
      'In Production': 'En producción',
      Planned: 'Planificada',
      Canceled: 'Cancelada',
      'Returning Series': 'En emisión',
      Ended: 'Finalizada',
      Pilot: 'Piloto',
    };
    return labels[status] ?? status;
  }

  localizeCountry(country: { iso_3166_1?: string; name?: string }): string {
    if (!country.iso_3166_1) return country.name ?? '';
    try {
      return new Intl.DisplayNames(['es'], { type: 'region' }).of(country.iso_3166_1) ?? country.name ?? country.iso_3166_1;
    } catch {
      return country.name ?? country.iso_3166_1;
    }
  }

  localizeLanguage(code: string): string {
    try {
      return new Intl.DisplayNames(['es'], { type: 'language' }).of(code) ?? code.toUpperCase();
    } catch {
      return code.toUpperCase();
    }
  }

  async saveReview(): Promise<void> {
    const request = this.loadRequest;
    const contentId = this.contentId;
    const type = this.type;
    const userId = this.currentUserId;
    this.error = '';
    this.notice = '';

    if (!userId) {
      this.error = 'Inicia sesión para publicar una reseña.';
      this.refreshView();
      return;
    }

    if (
      this.rating < 1 ||
      this.rating > 5 ||
      !Number.isInteger(this.rating * 2)
    ) {
      this.error = 'Selecciona una puntuación entre 1 y 5.';
      this.refreshView();
      return;
    }

    this.savingReview = true;
    this.refreshView();

    try {
      const { data, error } = await this.supabase.client
        .from('content_reviews')
        .upsert({
          user_id: userId,
          content_source: 'tmdb',
          content_type: type,
          content_id: contentId,
          rating: this.rating,
          review_text: this.reviewText.trim() || null,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'user_id,content_source,content_type,content_id'
        })
        .select('id, user_id, rating, review_text, created_at')
        .single();

      if (error) throw error;
      if (request !== this.loadRequest) return;

      this.myReview = data as Review;

      const index = this.reviews.findIndex(
        review => review.user_id === userId
      );

      if (index >= 0) {
        this.reviews[index] = this.myReview;
      } else {
        this.reviews.unshift(this.myReview);
      }

      await this.loadReviewProfiles(request);
      if (request !== this.loadRequest) return;
      this.myReview = this.reviews.find(
        review => review.user_id === userId
      ) ?? this.myReview;

      this.notice = 'Tu valoración se ha guardado correctamente.';

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error guardando la reseña:', error);
      this.error = error?.message || 'No se ha podido guardar tu reseña.';

    } finally {
      if (request === this.loadRequest) {
        this.savingReview = false;
        this.refreshView();
      }
    }
  }

  async deleteReview(): Promise<void> {
    // Confirm deletion before proceeding
    if (!window.confirm('¿Estás seguro de que quieres eliminar esta reseña? Esta acción no se puede deshacer.')) {
      return;
    }

    const request = this.loadRequest;
    const userId = this.currentUserId;
    const reviewId = this.myReview?.id;
    if (!userId || !this.myReview || !reviewId) return;

    this.error = '';
    this.notice = '';

    try {
      const { error } = await this.supabase.client
        .from('content_reviews')
        .delete()
        .eq('id', reviewId)
        .eq('user_id', userId);

      if (error) throw error;
      if (request !== this.loadRequest) return;

      this.reviews = this.reviews.filter(
        review => review.id !== reviewId
      );

      this.myReview = null;
      this.rating = 0;
      this.reviewText = '';

      this.notice = 'Tu reseña se ha eliminado.';

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error eliminando la reseña:', error);
      this.error = 'No se ha podido eliminar tu reseña.';

    } finally {
      this.refreshView();
    }
  }

  async toggleFavorite(): Promise<void> {
    const request = this.loadRequest;
    const userId = this.currentUserId;
    const contentId = this.contentId;
    const type = this.type;
    const wasFavorite = this.isFavorite;
    if (!userId || this.favoriteLoading) return;

    // Optimistic UI: update view immediately, then sync with backend.
    // If backend fails, roll back the UI state.
    this.favoriteLoading = true;
    this.error = '';
    this.isFavorite = !wasFavorite;
    this.notice = wasFavorite ? 'Quitando de favoritos...' : 'Añadiendo a favoritos...';
    this.refreshView();

    try {
      if (wasFavorite) {
        const { error } = await this.supabase.client
          .from('content_favorites')
          .delete()
          .eq('user_id', userId)
          .eq('content_source', 'tmdb')
          .eq('content_type', type)
          .eq('content_id', contentId);

        if (error) throw error;
        if (request !== this.loadRequest) return;

        this.notice = 'Se ha quitado de tus favoritos.';

      } else {
        const { error } = await this.supabase.client
          .from('content_favorites')
          .upsert({
            user_id: userId,
            content_source: 'tmdb',
            content_type: type,
            content_id: contentId
          }, {
            onConflict: 'user_id,content_source,content_type,content_id'
          });

        if (error) throw error;
        if (request !== this.loadRequest) return;

        this.notice = 'Añadido a tus favoritos.';
      }

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error actualizando favoritos:', error);
      // Rollback: restore original favorite state
      this.isFavorite = wasFavorite;
      this.notice = error?.message || 'No se han podido actualizar tus favoritos.';
    } finally {
      if (request === this.loadRequest) {
        this.favoriteLoading = false;
        this.refreshView();
      }
    }
  }

  get selectedListLabel(): string {
    if (this.selectedListId === this.createListOption) {
      return 'Crear una lista nueva';
    }

    return this.myLists.find(list => list.id === this.selectedListId)?.name
      ?? 'Selecciona una lista';
  }

  toggleListMenu(): void {
    this.listMenuOpen = !this.listMenuOpen;
  }

  onListSelectionChange(value: string): void {
    this.selectedListId = value;
    this.listMenuOpen = false;
    if (value !== this.createListOption) {
      this.newListName = '';
    }
    this.error = '';
    this.notice = '';
    this.refreshView();
  }

  async submitListAction(): Promise<void> {
    if (this.selectedListId === this.createListOption) {
      await this.createList();
      return;
    }

    await this.addToList();
  }

  async addToList(): Promise<void> {
    const request = this.loadRequest;
    const listId = this.selectedListId;
    const contentId = this.contentId;
    const type = this.type;
    if (!listId || this.addingToList) {
      this.error = 'Selecciona una lista primero.';
      this.refreshView();
      return;
    }

    this.addingToList = true;
    this.error = '';
    this.notice = '';
    this.refreshView();

    try {
      await this.listsService.addItem(listId, {
        source: 'tmdb',
        type,
        id: contentId
      });

      if (request !== this.loadRequest) return;
      this.notice = 'Contenido añadido a tu lista.';

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error añadiendo a la lista:', error);
      this.error = error?.message || 'No se ha podido añadir a la lista.';

    } finally {
      if (request === this.loadRequest) {
        this.addingToList = false;
        this.refreshView();
      }
    }
  }

  async createList(): Promise<void> {
    const request = this.loadRequest;
    const name = this.newListName.trim();

    if (!name || this.creatingList) {
      this.error = 'Escribe un nombre para tu nueva lista.';
      this.refreshView();
      return;
    }

    this.creatingList = true;
    this.error = '';
    this.notice = '';
    this.refreshView();

    try {
      const created = await this.listsService.createList({
        name,
        isPublic: false
      });

      if (request !== this.loadRequest) return;
      this.myLists = [created, ...this.myLists];
      this.selectedListId = created.id;
      this.newListName = '';

      await this.addToList();

    } catch (error: any) {
      if (request !== this.loadRequest) return;
      console.error('Error creando la lista:', error);
      this.error = error?.message || 'No se ha podido crear la lista.';

    } finally {
      if (request === this.loadRequest) {
        this.creatingList = false;
        this.refreshView();
      }
    }
  }

  getReviewDate(value: string): string {
    return new Date(value).toLocaleDateString('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }
}
