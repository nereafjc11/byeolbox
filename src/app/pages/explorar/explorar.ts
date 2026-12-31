import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { CategoriesService, Category } from '../../services/categories.service';
import { ClubsService, Club, CreateClubInput } from '../../services/clubs.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { TmdbService } from '../../services/tmdb.service';

interface CreatorProfile {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  bio?: string | null;
  interests?: string[] | null;
  followersCount: number;
  isFollowing: boolean;
}

interface ExploreRecommendation {
  id: string;
  title: string;
  content_type: string;
  category_slug: string;
  poster_url: string | null;
  overview: string | null;
  release_year: number | null;
  genres: string[] | null;
  tmdb_id?: number | null;
}

@Component({
  selector: 'app-explorar',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './explorar.html',
  styleUrl: './explorar.css'
})
export class Explorar implements OnInit {
  communityOnly = false;
  loading = true;
  errorMessage = '';
  searchQuery = '';
  userId: string | null = null;

  clubs: Club[] = [];
  categories: Category[] = [];
  selectedCategories: Category[] = [];
  creators: CreatorProfile[] = [];
  recommendations: ExploreRecommendation[] = [];
  followingIds = new Set<string>();
  followingInProgress = new Set<string>();
  clubActionInProgress = new Set<string>();

  showCreateClub = false;
  selectedCoverFile: File | null = null;
  selectedAvatarFile: File | null = null;
  coverPreview = '';
  avatarPreview = '';
  creatingClub = false;
  createClubError = '';
  createClubSuccess = '';
  newClub: CreateClubInput = {
    name: '',
    description: '',
    category_id: null,
    visibility: 'public',
    join_mode: 'open'
  };

  readonly fallbackAvatar = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Crect width=%2280%22 height=%2280%22 rx=%2240%22 fill=%22%23f0e3f5%22/%3E%3Ccircle cx=%2240%22 cy=%2230%22 r=%2215%22 fill=%22%23bd9acb%22/%3E%3Cpath d=%22M12 78c3-18 14-27 28-27s25 9 28 27%22 fill=%22%23845a91%22/%3E%3C/svg%3E';

  constructor(
    private supabase: SupabaseService,
    private categoriesService: CategoriesService,
    private clubsService: ClubsService,
    private preferencesService: UserPreferencesService,
    private tmdb: TmdbService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  async ngOnInit(): Promise<void> {
    this.communityOnly = this.route.snapshot.data['communityOnly'] === true;
    this.route.queryParamMap.subscribe(params => {
      this.searchQuery = params.get('q') ?? '';
      this.cdr.markForCheck();
    });
    await this.loadExplore();
  }

  get filteredClubs(): Club[] {
    const query = this.normalize(this.searchQuery);
    if (!query) return this.clubs;
    return this.clubs.filter(club => this.normalize(
      `${club.name} ${club.description ?? ''} ${club.category_name ?? ''} ${club.owner_name ?? ''}`
    ).includes(query));
  }

  get filteredCreators(): CreatorProfile[] {
    const query = this.normalize(this.searchQuery);
    if (!query) return this.creators;
    return this.creators.filter(item => this.normalize(
      `${item.display_name ?? ''} ${item.username ?? ''} ${item.bio ?? ''} ${(item.interests ?? []).join(' ')}`
    ).includes(query));
  }

  get filteredRecommendations(): ExploreRecommendation[] {
    const query = this.normalize(this.searchQuery);
    if (!query) return this.recommendations;
    return this.recommendations.filter(item => this.normalize(
      `${item.title} ${item.content_type} ${item.category_slug} ${item.overview ?? ''} ${(item.genres ?? []).join(' ')}`
    ).includes(query));
  }

  private normalize(value: string): string {
    return (value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  }

  private async loadExplore(): Promise<void> {
    this.loading = true;
    this.errorMessage = '';
    try {
      const user = await this.supabase.getCurrentUser();
      this.userId = user?.id ?? null;
      await Promise.all([
        this.loadClubs(),
        this.loadCategories(),
        this.loadCreators(),
        this.loadRecommendations()
      ]);
    } catch (error) {
      console.error('Error cargando Explorar:', error);
      this.errorMessage = 'No hemos podido cargar todas las recomendaciones. Vuelve a intentarlo.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  private async loadClubs(): Promise<void> {
    try {
      this.clubs = await this.clubsService.getPublicClubs(this.userId);
    } catch (error) {
      console.error('Error cargando comunidades:', error);
      this.clubs = [];
      this.errorMessage = 'No se pudieron cargar las comunidades. Inténtalo de nuevo.';
    }
  }

  private async loadCategories(): Promise<void> {
    try {
      const allCategories = await this.categoriesService.getActiveCategories();
      this.categories = allCategories; // El modal de comunidades necesita todas las categorías.

      if (!this.userId) {
        this.selectedCategories = [];
        return;
      }

      const selectedIds = await this.preferencesService.getMyPreferences(this.userId);
      this.selectedCategories = allCategories.filter(category =>
        selectedIds.includes(Number(category.id))
      );
    } catch (error) {
      console.error('Error cargando los intereses elegidos por el usuario:', error);
      this.categories = [];
      this.selectedCategories = [];
    }
  }

  private async loadCreators(): Promise<void> {
    try {
      let followedIds: string[] = [];
      if (this.userId) {
        const { data: follows, error } = await this.supabase.client
          .from('follows').select('following_id').eq('follower_id', this.userId);
        if (error) throw error;
        followedIds = (follows ?? []).map(row => row.following_id);
        this.followingIds = new Set(followedIds);
      }

      let query = this.supabase.client
        .from('profiles')
        .select('id, username, display_name, avatar_url, bio, interests')
        .eq('is_private', false);
      if (this.userId) query = query.neq('id', this.userId);

      const { data, error } = await query.limit(16);
      if (error) throw error;

      const candidates = (data ?? []).filter(profile => !followedIds.includes(profile.id));
      const creators = await Promise.all(candidates.slice(0, 8).map(async profile => {
        const { count, error: countError } = await this.supabase.client
          .from('follows').select('*', { count: 'exact', head: true })
          .eq('following_id', profile.id);
        if (countError) throw countError;
        return { ...profile, followersCount: count ?? 0, isFollowing: false } as CreatorProfile;
      }));
      this.creators = creators.sort((a, b) => b.followersCount - a.followersCount);
    } catch (error) {
      console.error('Error cargando creadores:', error);
      this.creators = [];
    }
  }

  private async loadRecommendations(): Promise<void> {
    try {
      const { data, error } = await this.supabase.client
        .from('community_catalog_items')
        .select('id, title, content_type, category_slug, poster_url, overview, release_year, genres, tmdb_id, created_at')
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) throw error;

      const rows = (data ?? []) as ExploreRecommendation[];
      const mixed = this.mixRecommendations(rows.map(item => ({
        ...item,
        poster_url: this.resolveCatalogImage(item.poster_url)
      })), 18);

      this.recommendations = await Promise.all(
        mixed.map(item => this.enrichRecommendationImage(item))
      );
    } catch (error) {
      console.error('Error cargando recomendaciones:', error);
      this.recommendations = [];
    }
  }

  private resolveCatalogImage(value: string | null): string | null {
    if (!value) return null;
    const url = value.trim();
    if (!url) return null;

    if (/^https?:\/\//i.test(url) || url.startsWith('data:image/')) return url;
    if (url.startsWith('/')) return this.tmdb.getPoster(url);

    // Las fichas de la comunidad guardan sus portadas en este bucket.
    return this.supabase.client.storage
      .from('community-posters')
      .getPublicUrl(url).data.publicUrl;
  }

  private async enrichRecommendationImage(item: ExploreRecommendation): Promise<ExploreRecommendation> {
    if (item.poster_url || !item.tmdb_id) return item;

    const type = item.content_type === 'movie' ? 'movie' : 'tv';
    try {
      const details = await this.tmdb.getDetails(Number(item.tmdb_id), type);
      if (details?.poster_path) item.poster_url = this.tmdb.getPoster(details.poster_path);
    } catch (error) {
      console.warn('No se pudo recuperar la portada de:', item.title, error);
    }
    return item;
  }

  getCategoryRoute(category: Category): string[] {
    const value = `${category?.slug ?? ''} ${category?.name ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (value.includes('serie') || value.includes('pelicula') || value.includes('cine') || value.includes('film')) {
      return ['/peliculas-series'];
    }
    if (value.includes('libro') || value.includes('lectura') || value.includes('book')) {
      return ['/catalogo-dinamico', 'libros'];
    }
    if (value.includes('musica') || value.includes('music')) {
      return ['/catalogo-dinamico', 'musica'];
    }
    if (value.includes('skincare') || value.includes('cuidado-piel')) {
      return ['/catalogo-dinamico', 'skincare'];
    }
    if (value.includes('belleza') || value.includes('beauty') || value.includes('maquillaje')) {
      return ['/catalogo-dinamico', 'belleza'];
    }
    return ['/catalogo-dinamico', category?.slug || 'libros'];
  }

  private mixRecommendations(items: ExploreRecommendation[], maxItems: number): ExploreRecommendation[] {
    const groupFor = (item: ExploreRecommendation): string => {
      const type = this.normalize(item.content_type || '');
      const slug = this.normalize(item.category_slug || '');
      if (['movie', 'tv', 'film', 'serie', 'pelicula'].includes(type) ||
          slug.includes('peliculas') || slug.includes('series') || slug.includes('cine')) return 'peliculas-series';
      if (type.includes('skincare') || slug.includes('skincare') || slug.includes('belleza')) return 'skincare';
      return slug || type || 'otros';
    };

    const groups = new Map<string, ExploreRecommendation[]>();
    for (const item of items) {
      const key = groupFor(item);
      const group = groups.get(key) ?? [];
      group.push(item);
      groups.set(key, group);
    }
    const preferred = ['peliculas-series', 'skincare'];
    const keys = [...preferred.filter(key => groups.has(key)), ...[...groups.keys()].filter(key => !preferred.includes(key))];
    const mixed: ExploreRecommendation[] = [];
    while (mixed.length < maxItems) {
      let added = false;
      for (const key of keys) {
        const next = groups.get(key)?.shift();
        if (next) {
          mixed.push(next);
          added = true;
          if (mixed.length >= maxItems) break;
        }
      }
      if (!added) break;
    }
    return mixed;
  }

  getCategoryIcon(category: Category): string {
    const value = this.normalize(`${category?.name ?? ''} ${category?.slug ?? ''}`);
    if (value.includes('pelicula') || value.includes('serie') || value.includes('cine')) return 'film';
    if (value.includes('skincare') || value.includes('belleza')) return 'star';
    if (value.includes('musica')) return 'music';
    if (value.includes('libro') || value.includes('lectura')) return 'book-open';
    if (value.includes('moda')) return 'shopping-bag';
    if (value.includes('viaje')) return 'map';
    return 'compass';
  }

  getClubIcon(club: Club): string {
    const value = this.normalize(`${club.category_name ?? ''} ${club.name}`);
    if (value.includes('pelicula') || value.includes('serie') || value.includes('cine')) return 'film';
    if (value.includes('skincare') || value.includes('belleza')) return 'star';
    if (value.includes('musica')) return 'music';
    if (value.includes('libro') || value.includes('lectura')) return 'book-open';
    if (value.includes('moda')) return 'shopping-bag';
    if (value.includes('viaje')) return 'map';
    return 'users';
  }

  openCreateClub(): void {
    this.createClubError = '';
    this.createClubSuccess = '';
    this.showCreateClub = true;
  }

  async openClub(club: Club): Promise<void> {
    if (!club.is_member && !club.has_pending_request) {
      await this.joinClub(club);
    }
    if (club.visibility === 'public') {
      this.router.navigate(['/comunidades', club.id], {
        state: { breadcrumbParent: { label: 'Explorar', url: '/explorar' } },
      });
    }
  }

  onClubImageSelected(event: Event, kind: 'cover' | 'avatar'): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      this.createClubError = 'Selecciona un archivo de imagen.';
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.createClubError = 'Cada imagen debe pesar menos de 5 MB.';
      input.value = '';
      return;
    }
    if (kind === 'cover') {
      this.selectedCoverFile = file;
      this.coverPreview = URL.createObjectURL(file);
    } else {
      this.selectedAvatarFile = file;
      this.avatarPreview = URL.createObjectURL(file);
    }
    this.createClubError = '';
  }

  closeCreateClub(): void {
    if (this.creatingClub) return;
    this.showCreateClub = false;
    this.selectedCoverFile = null;
    this.selectedAvatarFile = null;
    this.coverPreview = '';
    this.avatarPreview = '';
  }

  async createClub(): Promise<void> {
    if (!this.userId) {
      this.createClubError = 'Inicia sesión para crear una comunidad.';
      return;
    }
    this.creatingClub = true;
    this.createClubError = '';
    this.createClubSuccess = '';
    try {
      if (this.newClub.visibility === 'private') this.newClub.join_mode = 'approval';
      const created = await this.clubsService.createClub(this.newClub);
      let coverUrl: string | null = null;
      let avatarUrl: string | null = null;
      if (this.selectedCoverFile) coverUrl = await this.clubsService.uploadClubImage(this.selectedCoverFile, created.id, 'cover');
      if (this.selectedAvatarFile) avatarUrl = await this.clubsService.uploadClubImage(this.selectedAvatarFile, created.id, 'avatar');
      if (coverUrl || avatarUrl) {
        await this.clubsService.updateClubImages(created.id, { cover_url: coverUrl, avatar_url: avatarUrl });
      }
      this.newClub = { name: '', description: '', category_id: null, visibility: 'public', join_mode: 'open' };
      this.selectedCoverFile = null;
      this.selectedAvatarFile = null;
      this.coverPreview = '';
      this.avatarPreview = '';
      this.showCreateClub = false;
      await this.loadClubs();
      this.router.navigate(['/comunidades', created.id], {
        state: { breadcrumbParent: { label: 'Explorar', url: '/explorar' } },
      });
    } catch (error: any) {
      console.error('Error creando comunidad:', error);
      this.createClubError = error?.message || 'No se ha podido crear la comunidad. Inténtalo de nuevo.';
    } finally {
      this.creatingClub = false;
      this.cdr.markForCheck();
    }
  }

  async joinClub(club: Club): Promise<void> {
    if (!this.userId || this.clubActionInProgress.has(club.id) || club.is_member || club.has_pending_request) return;
    this.clubActionInProgress.add(club.id);
    this.errorMessage = '';
    this.cdr.markForCheck();
    try {
      if (club.join_mode === 'open') {
        await this.clubsService.joinOpenClub(club.id);
        club.is_member = true;
        club.member_count = (club.member_count ?? 0) + 1;
      } else {
        await this.clubsService.requestToJoin(club.id);
        club.has_pending_request = true;
      }
    } catch (error: any) {
      console.error('Error al unirse a la comunidad:', error);
      this.errorMessage = error?.message || 'No se ha podido completar la acción.';
    } finally {
      this.clubActionInProgress.delete(club.id);
      this.cdr.markForCheck();
    }
  }

  async followCreator(creator: CreatorProfile): Promise<void> {
    if (!this.userId || this.followingInProgress.has(creator.id) || creator.isFollowing) return;
    this.followingInProgress.add(creator.id);
    this.cdr.markForCheck();
    try {
      const { error } = await this.supabase.client.from('follows').insert({
        follower_id: this.userId,
        following_id: creator.id
      });
      if (error) throw error;
      creator.isFollowing = true;
      this.followingIds.add(creator.id);
    } catch (error) {
      console.error('No se pudo seguir al creador:', error);
      this.errorMessage = 'No se ha podido seguir este perfil. Inténtalo de nuevo.';
    } finally {
      this.followingInProgress.delete(creator.id);
      this.cdr.markForCheck();
    }
  }

  formatFollowers(value: number): string {
    if (value >= 1000) return `${(value / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mil`;
    return value.toLocaleString('es-ES');
  }

  getRecommendationType(type: string): string {
    const labels: Record<string, string> = {
      movie: 'Película', tv: 'Serie', book: 'Libro', music: 'Álbum',
      skincare: 'Cuidado de la piel', fashion: 'Moda y estilo', travel: 'Viaje', anime: 'Anime'
    };
    return labels[type] ?? 'Recomendación';
  }

  trackById(_index: number, item: { id: string }): string { return item.id; }
}
