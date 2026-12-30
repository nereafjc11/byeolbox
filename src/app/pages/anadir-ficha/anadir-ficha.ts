import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FichaDuplicateModals } from '../ficha-duplicate-modals/ficha-duplicate-modals';
import { SupabaseService } from '../../services/supabase.service';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';

import { CategoriesService } from '../../services/categories.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { TmdbService, CatalogItem } from '../../services/tmdb.service';

import {
  CommunityCatalogService,
  CommunityCatalogItem,
} from '../../services/community-catalog.service';

import {
  COMMUNITY_CATEGORIES,
  CommunityCategory,
  CommunityIconClass,
  CommunityCategoryOption,
} from '../../models/community-catalog.model';

@Component({
  selector: 'app-anadir-ficha',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, FichaDuplicateModals],
  templateUrl: './anadir-ficha.html',
  styleUrl: './anadir-ficha.css',
})
export class AnadirFicha implements OnInit, OnDestroy {
  categories: CommunityCategoryOption[] = [];
  loadingCategories = true;

  category: CommunityCategory = 'movie';
  private readonly requestedCategory: string | null;
  readonly editId: string | null;
  editItem: CommunityCatalogItem | null = null;
  currentPosterUrl: string | null = null;
  removePosterRequested = false;
  private initialFormSnapshot = '';
  private saved = false;

  get isEditMode(): boolean { return this.editId !== null; }

  get categoryLocked(): boolean {
    return this.isEditMode || this.resolveRequestedCategory(this.requestedCategory) !== null;
  }

  get pageTitle(): string {
    const titles: Record<CommunityCategory, string> = {
      movie: 'Añadir película',
      tv: 'Añadir serie',
      book: 'Añadir libro',
      music: 'Añadir ficha de música',
      skincare: 'Añadir producto de skincare',
      fashion: 'Añadir ficha de moda y estilo',
      travel: 'Añadir destino o lugar',
      other: 'Añadir ficha',
    };
    const title = titles[this.category].replace(/^Añadir /, '');
    return this.isEditMode ? `Editar ${title}` : 'Crear nueva ficha';
  }

  get backLink(): string {
    if (this.editId) return `/ficha-comunidad/${this.editId}`;
    return this.category === 'movie' || this.category === 'tv'
      ? '/peliculas-series'
      : `/catalogo-dinamico/${this.selectedCategory.categorySlug}`;
  }

  title = '';
  originalTitle = '';
  year: number | null = null;
  overview = '';
  country = '';
  genresText = '';

  details: Record<string, string | number | null> = {};

  posterFile: File | null = null;
  posterPreview: string | null = null;

  tmdbResults: CatalogItem[] = [];
  communityMatches: CommunityCatalogItem[] = [];
  selectedTmdb: CatalogItem | null = null;
  similarTmdbPosterPath: string | null = null;
  private similarPosterRequest = 0;

  checking = false;
  saving = false;
  verificationFailed = false;

  error = '';
  notice = '';

  showDuplicate = false;
  duplicateItem: CommunityCatalogItem | null = null;

  // Datos recuperados de TMDB para fichas antiguas.
  duplicateTmdbPosterPath: string | null = null;
  duplicateTmdbId: number | null = null;

  showSimilar = false;
  confirmedDifferent = false;

  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private searchRequest = 0;

  constructor(
    public tmdb: TmdbService,
    private community: CommunityCatalogService,
    private router: Router,
    private categoriesService: CategoriesService,
    private preferencesService: UserPreferencesService,
    private cdr: ChangeDetectorRef,
    private route: ActivatedRoute,
    private supabase: SupabaseService,
    private breadcrumbs: BreadcrumbsService,
  ) {
    this.requestedCategory = this.route.snapshot.queryParamMap.get('category');
    this.editId = this.route.snapshot.paramMap.get('id');
  }

  async ngOnInit(): Promise<void> {
    this.loadingCategories = true;
    this.error = '';
    this.breadcrumbs.setContext({
      routePath: this.router.url.split('?')[0],
      parents: [],
      currentLabel: this.isEditMode ? 'Editar ficha' : 'Crear ficha',
    });

    if (this.editId) {
      try {
        const [{ data: authData, error: authError }, item] = await Promise.all([
          this.supabase.client.auth.getUser(),
          this.community.getById(this.editId),
        ]);
        if (authError || !authData.user) throw new Error('Inicia sesión para editar esta ficha.');
        if (!item) throw new Error('No hemos encontrado esta ficha.');
        if (!item.created_by || item.created_by !== authData.user.id) {
          throw new Error('Solo quien creó esta ficha puede editarla. Las fichas antiguas sin creador no se pueden editar.');
        }
        const option = this.resolveRequestedCategory(item.content_type)
          ?? COMMUNITY_CATEGORIES.find((candidate) => candidate.id === 'other');
        if (!option) throw new Error('No hay un formulario compatible para esta ficha.');
        this.editItem = item;
        this.categories = [...COMMUNITY_CATEGORIES];
        this.category = option.id;
        this.title = item.title;
        this.originalTitle = item.original_title ?? '';
        this.year = item.release_year;
        this.overview = item.overview ?? '';
        this.country = item.country ?? '';
        this.genresText = (item.genres ?? []).join(', ');
        this.details = { ...(item.details ?? {}) };
        this.currentPosterUrl = item.poster_url;
        this.initialFormSnapshot = this.formSnapshot();
        this.setBreadcrumbContext();
        if (!this.route.snapshot.queryParamMap.has('category')) {
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { category: item.category_slug || item.content_type },
            queryParamsHandling: 'merge',
            replaceUrl: true,
          });
        }
      } catch (error) {
        this.error = error instanceof Error ? error.message : 'No se pudo cargar la ficha para editar.';
      } finally {
        this.loadingCategories = false;
        this.cdr.detectChanges();
      }
      return;
    }

    const requested = this.resolveRequestedCategory(this.requestedCategory);
    if (requested) {
      this.categories = [requested];
      this.category = requested.id;
      this.setBreadcrumbContext();
      this.loadingCategories = false;
      this.initialFormSnapshot = this.formSnapshot();
      this.cdr.detectChanges();
      return;
    }

    try {
      const [available, selectedIds] = await Promise.all([
        this.categoriesService.getActiveCategories(),
        this.preferencesService.getMyPreferences(),
      ]);

      const selected = available.filter((category) => selectedIds.includes(Number(category.id)));

      const selectedSlugs = selected.map((category) =>
        this.normalizeCategory(`${category.slug} ${category.name}`),
      );

      this.categories = COMMUNITY_CATEGORIES.filter((option) =>
        selectedSlugs.some((slug) => this.matchesPreference(option.id, slug)),
      );

      if (this.categories.length > 0) {
        this.category = this.categories[0].id;
        this.setBreadcrumbContext();
      } else {
        this.error =
          'No tienes categorías seleccionadas. Ve a tu perfil y elige tus intereses para poder crear fichas.';
      }
      this.initialFormSnapshot = this.formSnapshot();
    } catch (error) {
      console.error('Error cargando las categorías:', error);
      this.error = 'No hemos podido cargar tus categorías. Recarga la página e inténtalo de nuevo.';
    } finally {
      this.loadingCategories = false;
      this.cdr.detectChanges();
    }
  }

  private resolveRequestedCategory(value: string | null): CommunityCategoryOption | null {
    if (!value) return null;
    const slug = this.normalizeCategory(value);
    const aliases: Record<CommunityCategory, string[]> = {
      movie: ['peliculasserie', 'peliculas', 'cine', 'series', 'movie'],
      tv: ['television', 'tv', 'serie'],
      book: ['libros', 'lectura', 'book'],
      music: ['musica', 'music'],
      skincare: ['skincare', 'belleza', 'beauty'],
      fashion: ['modaestilo', 'moda', 'estilo', 'fashion'],
      travel: ['viajes', 'viaje', 'travel', 'turismo'],
      other: ['otros', 'otro', 'other'],
    };
    const match = COMMUNITY_CATEGORIES.find((option) => aliases[option.id].some((alias) => slug.includes(alias)));
    return match ?? null;
  }

  private normalizeCategory(value: string): string {
    return value
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  private matchesPreference(id: CommunityCategory, slug: string): boolean {
    const aliases: Record<CommunityCategory, string[]> = {
      movie: ['peliculasserie', 'peliculas', 'cine', 'series'],
      tv: ['peliculasserie', 'peliculas', 'cine', 'series'],
      book: ['libros', 'lectura', 'book'],
      music: ['musica', 'music'],
      skincare: ['skincare', 'belleza', 'beauty'],
      fashion: ['modaestilo', 'moda', 'estilo', 'fashion'],
      travel: ['viajes', 'viaje', 'travel', 'turismo'],
      other: ['otros', 'otro', 'other'],
    };

    return aliases[id].some((alias) => slug.includes(alias));
  }

  getCategoryIcon(id: CommunityCategory): CommunityIconClass {
    return COMMUNITY_CATEGORIES.find((category) => category.id === id)?.icon ?? 'bo-image';
  }

  get selectedCategory(): CommunityCategoryOption {
    return (
      this.categories.find((x) => x.id === this.category) ??
      COMMUNITY_CATEGORIES.find((x) => x.id === this.category)!
    );
  }

  get formFields() {
    if (!this.isEditMode || this.category !== 'other') return this.selectedCategory.fields;
    const labels: Record<string, string> = {
      itemType: 'Tipo de contenido', reference: 'Enlace de referencia', location: 'Ubicación',
      city: 'Ciudad', country: 'País', cuisine: 'Tipo de gastronomía', specialties: 'Especialidades',
      creator: 'Creador/a', technique: 'Técnica', discipline: 'Disciplina', date: 'Fecha',
      brand: 'Marca', category: 'Categoría', price: 'Precio', experienceType: 'Tipo de experiencia',
    };
    const existing = Object.keys(this.details).map((key) => ({
      key,
      label: labels[key] ?? key.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toLocaleUpperCase()),
      type: typeof this.details[key] === 'number' ? 'number' as const : 'text' as const,
      required: false,
    }));
    const fields = [...this.selectedCategory.fields];
    for (const field of existing) {
      if (!fields.some((candidate) => candidate.key === field.key)) fields.push(field);
    }
    return fields;
  }

  get usesTmdb(): boolean {
    return !this.isEditMode && (this.category === 'movie' || this.category === 'tv');
  }

  get previewImageUrl(): string | null {
    return this.posterPreview ?? (this.removePosterRequested ? null : this.currentPosterUrl);
  }

  get hasUnsavedChanges(): boolean {
    return !this.saved && this.initialFormSnapshot !== '' && this.formSnapshot() !== this.initialFormSnapshot;
  }

  canDeactivate(): boolean {
    return !this.hasUnsavedChanges || this.saving || window.confirm('Tienes cambios sin guardar. ¿Quieres salir de todas formas?');
  }

  @HostListener('window:beforeunload', ['$event'])
  warnBeforeUnload(event: BeforeUnloadEvent): void {
    if (!this.hasUnsavedChanges || this.saving) return;
    event.preventDefault();
    event.returnValue = '';
  }

  private formSnapshot(): string {
    return JSON.stringify({
      category: this.category, title: this.title, originalTitle: this.originalTitle,
      year: this.year, overview: this.overview, country: this.country,
      genresText: this.genresText, details: this.details,
      currentPosterUrl: this.currentPosterUrl, removePosterRequested: this.removePosterRequested,
      poster: this.posterFile ? [this.posterFile.name, this.posterFile.size, this.posterFile.lastModified] : null,
    });
  }

  get previewTitle(): string {
    return this.title.trim() || 'Tu nueva ficha';
  }

  get previewSubtitle(): string {
    return [this.year ? String(this.year) : '', this.selectedCategory.label]
      .filter(Boolean)
      .join(' · ');
  }

  selectCategory(category: CommunityCategory): void {
    if (!this.categories.some((item) => item.id === category)) return;
    if (this.category === category) return;

    this.category = category;
    this.setBreadcrumbContext();
    this.searchRequest++;
    this.similarPosterRequest++;

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }

    this.details = {};
    this.selectedTmdb = null;
    this.tmdbResults = [];
    this.communityMatches = [];
    this.similarTmdbPosterPath = null;
    this.showSimilar = false;
    this.showDuplicate = false;
    this.duplicateItem = null;
    this.duplicateTmdbId = null;
    this.duplicateTmdbPosterPath = null;
    this.confirmedDifferent = false;
    this.checking = false;
    this.verificationFailed = false;
    this.notice = '';
    this.error = '';
    this.originalTitle = '';
    this.year = null;
  }

  private setBreadcrumbContext(): void {
    const category = this.breadcrumbs.category(this.selectedCategory.categorySlug);
    const parents = this.isEditMode && this.editItem
      ? [category, { label: this.editItem.title, url: `/ficha-comunidad/${this.editItem.id}` }]
      : [category];
    this.breadcrumbs.setContext({
      routePath: this.router.url.split('?')[0],
      parents,
      currentLabel: this.isEditMode ? this.pageTitle : 'Crear ficha',
    });
  }

  dismissDuplicate(): void {
    // Cerrar el aviso no elimina la coincidencia: save() seguirá bloqueándola.
    this.showDuplicate = false;
  }

  onTitleChange(): void {
    this.error = '';
    this.notice = '';
    this.searchRequest++;
    this.similarPosterRequest++;
    this.showSimilar = false;
    this.showDuplicate = false;
    this.duplicateItem = null;
    this.duplicateTmdbId = null;
    this.duplicateTmdbPosterPath = null;
    this.confirmedDifferent = false;
    this.selectedTmdb = null;
    this.tmdbResults = [];
    this.communityMatches = [];
    this.similarTmdbPosterPath = null;
    this.verificationFailed = false;
    this.checking = false;

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }

    const value = this.title.trim();
    if (!this.usesTmdb || value.length < 2) return;

    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      void this.checkMatches(value);
    }, 450);
  }

  async checkMatches(value = this.title.trim()): Promise<void> {
    if (!this.usesTmdb || value.trim().length < 2) return;

    const request = ++this.searchRequest;
    const category = this.category as 'movie' | 'tv';
    this.checking = true;
    this.verificationFailed = false;
    this.error = '';

    try {
      const [tmdbResult, communityResult] = await Promise.allSettled([
        this.tmdb.search(value, category),
        this.community.findMatches(value, category),
      ]);

      if (request !== this.searchRequest) return;

      this.tmdbResults = tmdbResult.status === 'fulfilled'
        ? tmdbResult.value.slice(0, 8)
        : [];
      this.communityMatches = communityResult.status === 'fulfilled'
        ? communityResult.value
        : [];

      if (tmdbResult.status === 'rejected' || communityResult.status === 'rejected') {
        this.verificationFailed = true;
        this.error = 'No hemos podido comprobar todas las coincidencias. No publiques todavía la ficha; inténtalo de nuevo.';
        return;
      }

      this.similarTmdbPosterPath = null;
      if (this.communityMatches.length) {
        void this.loadSimilarPoster(this.communityMatches[0]);
      }

      const exact = this.communityMatches.find((item) => {
        const sameTitle = this.normalize(item.title) === this.normalize(value);
        const sameYear = item.release_year === this.year;
        return sameTitle && sameYear;
      });

      if (exact) {
        // Una coincidencia exacta se avisa inmediatamente al escribir el título.
        this.duplicateItem = exact;
        this.showSimilar = false;
        this.confirmedDifferent = false;
        this.showDuplicate = true;
        await this.loadDuplicatePoster(exact);
        if (request !== this.searchRequest) return;
      } else {
        this.duplicateItem = null;
        this.showDuplicate = false;
        this.showSimilar = false;
        this.confirmedDifferent = false;
      }
    } catch (error) {
      console.error('Error comprobando coincidencias:', error);
      if (request === this.searchRequest) {
        this.verificationFailed = true;
        this.error = 'No hemos podido comprobar las coincidencias. Inténtalo de nuevo.';
      }
    } finally {
      if (request === this.searchRequest) {
        this.checking = false;
        this.cdr.detectChanges();
      }
    }
  }

  async chooseTmdb(item: CatalogItem): Promise<void> {
    this.searchRequest++;
    this.selectedTmdb = item;
    this.title = item.title || item.name || this.title;
    this.originalTitle = item.title || item.name || '';

    const date = item.release_date || item.first_air_date;
    this.year = date ? Number(date.slice(0, 4)) : null;
    this.overview = item.overview || '';

    this.duplicateItem = null;
    this.duplicateTmdbId = null;
    this.duplicateTmdbPosterPath = null;
    this.showDuplicate = false;
    this.showSimilar = false;
    this.confirmedDifferent = false;
    this.verificationFailed = false;
    this.notice = '';
    this.error = '';

    try {
      const existing = await this.community.findByTmdbId(item.id, this.category);
      if (existing) {
        this.duplicateItem = existing;
        await this.loadDuplicatePoster(existing);
        this.showDuplicate = true;
        this.notice = 'Esta película o serie ya está publicada en Byeolbox.';
        return;
      }

      const exact = await this.community.findExactTitle(this.title, this.year, this.category);
      if (exact) {
        this.duplicateItem = exact;
        await this.loadDuplicatePoster(exact);
        this.showDuplicate = true;
        this.notice = 'Ya existe una ficha con este título y año.';
        return;
      }

      this.notice = 'Este contenido está disponible en TMDB. Ábrelo para valorarlo y reseñarlo.';
    } catch (error) {
      console.error('Error comprobando la ficha existente:', error);
      this.verificationFailed = true;
      this.error = 'No hemos podido comprobar si ya existe una ficha comunitaria. Puedes abrir la ficha de TMDB, pero no crear una copia.';
    }
  }

  openSelectedTmdb(): void {
    if (!this.selectedTmdb || !this.usesTmdb) return;
    void this.router.navigate(['/contenido', this.category, this.selectedTmdb.id]);
  }

  onPosterSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;

    this.error = '';

    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.error = 'Elige una imagen JPG, PNG o WEBP.';
      input.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.error = 'La imagen no puede superar los 5 MB.';
      input.value = '';
      return;
    }

    if (this.posterPreview) {
      URL.revokeObjectURL(this.posterPreview);
    }

    this.posterFile = file;
    this.posterPreview = URL.createObjectURL(file);
    this.removePosterRequested = false;
  }

  removePoster(): void {
    if (this.posterPreview) {
      URL.revokeObjectURL(this.posterPreview);
    }

    this.posterPreview = null;
    this.posterFile = null;
    this.removePosterRequested = this.isEditMode && !!this.currentPosterUrl;
  }

  keepCurrentPoster(): void {
    this.removePosterRequested = false;
  }

  confirmDifferent(): void {
    if (!this.confirmedDifferent || this.verificationFailed) return;
    this.showSimilar = false;
    void this.save();
  }

 private async loadDuplicatePoster(item: CommunityCatalogItem): Promise<void> {
  this.duplicateTmdbPosterPath = null;
  this.duplicateTmdbId = item.tmdb_id ?? null;

  if (item.content_type !== 'movie' && item.content_type !== 'tv') {
    return;
  }

  try {
    let tmdbId = item.tmdb_id;
    let tmdbResult: CatalogItem | null = null;

    // Si la ficha antigua no tiene ID de TMDB, buscamos por título.
    if (!tmdbId) {
      const results = await this.tmdb.search(item.title, item.content_type);

      tmdbResult = results.find((result) => {
        const resultTitle = result.title || result.name || '';
        const resultDate = result.release_date || result.first_air_date;
        const resultYear = resultDate
          ? Number(resultDate.slice(0, 4))
          : null;

        return (
          this.normalize(resultTitle) === this.normalize(item.title) &&
          (!item.release_year || resultYear === item.release_year)
        );
      }) ?? null;

      if (!tmdbResult) return;

      tmdbId = tmdbResult.id;
      this.duplicateTmdbId = tmdbResult.id;
    }

    // Recuperamos todos los detalles para obtener también el año.
    const details = await this.tmdb.getDetails(tmdbId, item.content_type);

    const date =
      details?.release_date ||
      details?.first_air_date ||
      tmdbResult?.release_date ||
      tmdbResult?.first_air_date;

    // Actualizamos el objeto local para que el modal muestre el año.
    // Esto NO modifica ni guarda la ficha en Supabase.
    if (!item.release_year && date) {
      item.release_year = Number(date.slice(0, 4));
    }

    // Recuperamos el póster solamente si la ficha no tiene uno propio.
    if (!item.poster_url) {
      this.duplicateTmdbPosterPath =
        details?.poster_path ||
        tmdbResult?.poster_path ||
        null;
    }

    if (this.duplicateItem?.id === item.id) {
      this.cdr.detectChanges();
    }
  } catch (error) {
    console.warn(
      'No se ha podido recuperar la información de TMDB:',
      error
    );
  }
}

  private async loadSimilarPoster(item: CommunityCatalogItem): Promise<void> {
    const request = ++this.similarPosterRequest;
    this.similarTmdbPosterPath = null;

    if (item.poster_url) return;
    if (item.content_type !== 'movie' && item.content_type !== 'tv') return;

    try {
      if (item.tmdb_id) {
        const details = await this.tmdb.getDetails(item.tmdb_id, item.content_type);
        if (request === this.similarPosterRequest) {
          this.similarTmdbPosterPath = details?.poster_path ?? null;
        }
      } else {
        const results = await this.tmdb.search(item.title, item.content_type);
        const match = results.find((result) => {
          const resultTitle = result.title || result.name || '';
          const date = result.release_date || result.first_air_date;
          const resultYear = date ? Number(date.slice(0, 4)) : null;

          return (
            this.normalize(resultTitle) === this.normalize(item.title) &&
            (!item.release_year || resultYear === item.release_year)
          );
        });

        if (request === this.similarPosterRequest) {
          this.similarTmdbPosterPath = match?.poster_path ?? null;
        }
      }

      if (request === this.similarPosterRequest) {
        this.cdr.detectChanges();
      }
    } catch (error) {
      console.warn('No se ha podido recuperar el póster de la ficha similar:', error);
    }
  }

  openExisting(): void {
    if (!this.duplicateItem) return;

    const item = this.duplicateItem;

    if (item.content_type === 'movie' || item.content_type === 'tv') {
      const tmdbId = item.tmdb_id ?? this.duplicateTmdbId;

      if (tmdbId) {
        void this.router.navigate(['/contenido', item.content_type, tmdbId]);
        return;
      }
    }

    void this.router.navigate(['/ficha-comunidad', item.id]);
  }

  async save(): Promise<void> {
    this.error = '';
    if (this.saving) return;

    if (!this.categories.some((item) => item.id === this.category)) {
      this.error = 'Selecciona una de tus categorías disponibles.';
      return;
    }
    if (!this.title.trim()) {
      this.error = 'Escribe un título antes de continuar.';
      return;
    }
    if (this.checking) {
      this.error = 'Espera a que termine la comprobación de coincidencias.';
      return;
    }
    if (this.usesTmdb && this.verificationFailed) {
      this.error = 'No se han podido comprobar las coincidencias. Inténtalo de nuevo antes de publicar.';
      return;
    }
    if (this.usesTmdb && this.selectedTmdb) {
      this.notice = 'Este contenido ya tiene ficha en TMDB. Ábrela para valorarlo y reseñarlo.';
      return;
    }
    const missing = !this.isEditMode && this.formFields
      .filter((field) => field.required)
      .some((field) => !String(this.details[field.key] ?? '').trim());
    if (missing) {
      this.error = 'Completa los campos obligatorios de esta categoría.';
      return;
    }

    // Al pulsar «Crear ficha», mostrar siempre la comparación de similitudes
    // si la búsqueda encontró fichas comunitarias. El aviso de duplicado ya
    // se muestra mientras se escribe; cerrarlo permite revisar la comparación.
    // La protección definitiva contra duplicados exactos sigue en el servicio.
    if (this.usesTmdb && this.communityMatches.length > 0 && !this.confirmedDifferent) {
      this.showDuplicate = false;
      this.showSimilar = true;
      return;
    }
    if (this.showSimilar && !this.confirmedDifferent) return;

    this.saving = true;
    try {
      const input = {
        category: this.category,
        title: this.title,
        original_title: this.originalTitle || null,
        release_year: this.year,
        overview: this.overview,
        country: this.country || (this.category === 'travel' ? String(this.details['country'] ?? '') : ''),
        genres: this.genresText.split(',').map((value) => value.trim()).filter(Boolean),
        tmdb_id: null,
        poster: this.posterFile,
        details: this.details,
        category_slug: this.shouldPreserveUnknownEditType ? this.editItem?.category_slug
          : this.editItem?.content_type === this.category ? this.editItem.category_slug : undefined,
        content_type: this.shouldPreserveUnknownEditType ? this.editItem?.content_type : undefined,
        removePoster: this.removePosterRequested,
      };
      const item = this.editId
        ? await this.community.update(this.editId, input)
        : await this.community.create(input);
      if (this.editId) {
        this.saved = true;
        await this.router.navigate(['/ficha-comunidad', item.id], {
          state: { catalogNotice: 'Cambios guardados.' },
        });
      } else {
        await this.router.navigate(['/ficha-comunidad', item.id]);
      }
    } catch (error: any) {
      const message = error?.message || 'No se ha podido publicar la ficha.';
      if (message.startsWith('DUPLICATE:')) {
        const duplicateId = message.split(':')[1];
        await this.router.navigate(['/ficha-comunidad', duplicateId]);
      } else {
        this.error = message;
      }
    } finally {
      this.saving = false;
    }
  }

  private get shouldPreserveUnknownEditType(): boolean {
    return !!this.editItem && this.category === 'other'
      && !COMMUNITY_CATEGORIES.some((option) => option.id === this.editItem?.content_type);
  }

  ngOnDestroy(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    if (this.posterPreview) {
      URL.revokeObjectURL(this.posterPreview);
    }
  }

  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLocaleLowerCase();
  }
}
