import {
  ChangeDetectorRef,
  Component,
  OnInit,
  inject
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { TmdbService } from '../../services/tmdb.service';
import { CategoriesService } from '../../services/categories.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { normalizeCategoryName, formatRelativeTimeSpanish } from '../../services/category.service';

type FeedTab = 'forYou' | 'following' | 'friends' | 'communities';
type ActivityType = 'post' | 'review' | 'list' | 'favorite';

interface FeedProfile {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
  is_private?: boolean;
}

interface SuggestedProfile extends FeedProfile {
  sharedTasteCount: number;
}

interface FeedComment {
  id: string;
  post_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profile?: FeedProfile;
}

interface FollowData {
  following: string[];
  followers: string[];
  friends: string[];
}

// Filas reales de la tabla club_posts (publicaciones de comunidades/clubs).
interface ClubPostRow {
  id: string;
  club_id: string;
  user_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
}

interface HomeDiscoveryItem {
  id: string;
  title: string;
  content_type: string;
  category_slug: string;
  poster_url: string | null;
  release_year: number | null;
  tmdb_id: number | null;
}

interface FeedItem {
  id: string;
  type: ActivityType;
  user_id: string;
  created_at: string;
  created_at_es?: string;
  profile?: FeedProfile;

  // Publicación
  content?: string | null;
  image_url?: string | null;
  content_source?: string | null;
  content_type?: string | null;
  content_id?: string | null;
  is_public?: boolean;
  /** Publicación creada dentro de una comunidad (club_posts): sin me gusta ni comentarios. */
  isClubPost?: boolean;
  liked?: boolean;
  likeCount?: number;
  commentCount?: number;
  comments?: FeedComment[];
  commentsOpen?: boolean;
  commentDraft?: string;
  sendingComment?: boolean;

  // Reseña / favorito
  rating?: number;
  review_text?: string | null;
  title?: string;
  posterUrl?: string | null;

  // Lista
  listName?: string;
  description?: string | null;
}

interface RecentFriendPost {
  id: string;
  image_url: string;
  content: string | null;
  created_at: string;
  profile: FeedProfile;
}

// Módulos de descubrimiento intercalados (trabajo en curso de la nueva home)
interface DiscoveryModule {
  id: string;
  title: string;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  items: any[];
}

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './home.html',
  styleUrl: './home.css'
})
export class Home implements OnInit {
  private supabase = inject(SupabaseService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);
  private tmdb = inject(TmdbService);
  private categoriesService = inject(CategoriesService);
  private preferencesService = inject(UserPreferencesService);

  // Datos de usuario / compositor
  displayName = '';
  avatarUrl: string | null = null;
  email = '';
  userId = '';
  newPostContent = '';
  posting = false;
  showComposer = false;
  errorMessage = '';
  statusMessage = '';

  readonly fallbackAvatar =
    'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Crect width=%2280%22 height=%2280%22 rx=%2240%22 fill=%22%23efe3f3%22/%3E%3Ccircle cx=%2240%22 cy=%2230%22 r=%2215%22 fill=%22%23b994c4%22/%3E%3Cpath d=%22M12 78c3-18 14-27 28-27s25 9 28 27%22 fill=%22%23845a91%22/%3E%3C/svg%3E';

  // Estado del feed
  activeTab: FeedTab = 'forYou';
  posts: FeedItem[] = [];
  loading = true;
  loadingCategories = true;
  private feedRequestId = 0;
  private followDataPromise: Promise<FollowData> | null = null;
  private suggestionsLoaded = false;

  // Rail derecho
  myCategories: any[] = [];
  discoveryItems: HomeDiscoveryItem[] = [];
  suggestedProfiles: SuggestedProfile[] = [];
  followingProfileIds = new Set<string>();

  // Tira de amistades
  recentFriendPosts: RecentFriendPost[] = [];
  recentFriendsError = false;

  // Módulos de descubrimiento (nueva home intercalada, aún no renderizados en plantilla)
  peopleModule: DiscoveryModule = { id: 'people', title: 'Personas que quizá te interesen', loaded: false, loading: false, error: null, items: [] };
  discoveriesModule: DiscoveryModule = { id: 'discoveries', title: 'Descubrimientos para ti', loaded: false, loading: false, error: null, items: [] };
  communitiesModule: DiscoveryModule = { id: 'communities', title: 'Comunidades que podrían interesarte', loaded: false, loading: false, error: null, items: [] };
  trendsModule: DiscoveryModule = { id: 'trends', title: 'Tendencias en tus universos', loaded: false, loading: false, error: null, items: [] };
  listsModule: DiscoveryModule = { id: 'lists', title: 'Listas que te pueden gustar', loaded: false, loading: false, error: null, items: [] };

  // ---------------- Ciclo de vida ----------------

 async ngOnInit(): Promise<void> {
  this.loadingCategories = true;

  try {
    const { data, error } = await this.supabase.client.auth.getSession();

    if (error || !data.session) {
      await this.router.navigate(['/auth/login']);
      return;
    }

    this.userId = data.session.user.id;
    this.email = data.session.user.email ?? '';

    // Obtener los datos reales del perfil desde Supabase
    const { data: profile, error: profileError } = await this.supabase.client
      .from('profiles')
      .select('display_name, avatar_url')
      .eq('id', this.userId)
      .maybeSingle();

    if (profileError) {
      console.error('Error al cargar el perfil de Home:', profileError);
    }

    // Usar los datos del perfil y, si faltan, recurrir a los metadatos
    const meta = data.session.user.user_metadata as {
      display_name?: string;
      full_name?: string;
    } | null;

    this.displayName =
      profile?.display_name ||
      meta?.display_name ||
      meta?.full_name ||
      this.email.split('@')[0] ||
      '';

    this.avatarUrl = profile?.avatar_url || null;

    this.cdr.markForCheck();

    // Cargar el contenido inicial de Home
    await this.loadInitialData();

  } catch (error) {
    console.error('Error inicializando Inicio:', error);
    this.errorMessage = 'No se ha podido iniciar la página.';
    this.loading = false;
    this.cdr.markForCheck();
  }
}

  private async loadInitialData(): Promise<void> {
    await Promise.all([
      this.loadMyCategories(),
      this.loadFeed(),
      this.loadRecentFriendPosts(),
      this.loadPeopleModule(),
      this.loadCommunitiesModule(),
      this.loadTrendsModule(),
      this.loadListsModule()
    ]);
  }

  // ---------------- Categorías / descubrimientos del rail ----------------

  private async loadMyCategories(): Promise<void> {
    this.loadingCategories = true;
    this.cdr.markForCheck();
    try {
      const [allCategories, selectedIds] = await Promise.all([
        this.categoriesService.getActiveCategories(),
        this.preferencesService.getMyPreferences(this.userId)
      ]);
      this.myCategories = allCategories.filter(category =>
        selectedIds.includes(Number(category.id))
      );
      await this.loadMyDiscoveries();
    } catch (error) {
      console.error('Error cargando los intereses de Inicio:', error);
      this.myCategories = [];
    } finally {
      this.loadingCategories = false;
      this.cdr.markForCheck();
    }
  }

  private async loadMyDiscoveries(): Promise<void> {
    this.discoveryItems = [];
    if (!this.myCategories.length) return;

    const categorySlugs = [...new Set(this.myCategories.map(category => {
      const route = this.getCategoryRoute(category);
      if (route[0] === '/peliculas-series') return 'peliculas-series';
      return route[1] || category.slug;
    }).filter(Boolean))];

    if (!categorySlugs.length) return;

    try {
      const { data, error } = await this.supabase.client
        .from('community_catalog_items')
        .select('id,title,content_type,category_slug,poster_url,release_year,tmdb_id')
        .in('category_slug', categorySlugs)
        .order('created_at', { ascending: false })
        .limit(12);

      if (error) throw error;

      const items = (data ?? []) as HomeDiscoveryItem[];
      this.discoveryItems = await Promise.all(items.map(item => this.enrichDiscoveryImage(item)));
      this.discoveriesModule = {
        ...this.discoveriesModule,
        loaded: true,
        loading: false,
        error: null,
        items: this.discoveryItems.slice(0, 8)
      };
    } catch (error) {
      console.error('Error cargando descubrimientos de Inicio:', error);
      this.discoveryItems = [];
      this.discoveriesModule = { ...this.discoveriesModule, loaded: true, loading: false, error: 'Error cargando descubrimientos', items: [] };
    }
    this.cdr.markForCheck();
  }

  private resolveCommunityPoster(value: string | null): string | null {
    if (!value) return null;
    const url = value.trim();
    if (!url) return null;
    if (/^https?:\/\//i.test(url) || url.startsWith('data:image/')) return url;
    if (url.startsWith('/')) return this.tmdb.getPoster(url);
    return this.supabase.client.storage
      .from('community-posters')
      .getPublicUrl(url).data.publicUrl;
  }

  private async enrichDiscoveryImage(item: HomeDiscoveryItem): Promise<HomeDiscoveryItem> {
    item.poster_url = this.resolveCommunityPoster(item.poster_url);
    if (item.poster_url || !item.tmdb_id) return item;

    const type = item.content_type === 'movie' ? 'movie' : 'tv';
    try {
      const details = await this.tmdb.getDetails(Number(item.tmdb_id), type);
      if (details?.poster_path) item.poster_url = this.tmdb.getPoster(details.poster_path);
    } catch (error) {
      console.warn('No se pudo recuperar el póster de:', item.title, error);
    }
    return item;
  }

  // ---------------- Pestañas ----------------

  async changeTab(tab: FeedTab): Promise<void> {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.cdr.markForCheck();
    await this.loadFeed();
  }

  // ---------------- Datos de seguimiento / amistad ----------------

  /**
   * Los datos de seguimiento se cachean durante la sesión: así cada carga del
   * feed comparte una única consulta en lugar de repetirla por pestaña.
   */
  private getFollowData(): Promise<FollowData> {
    if (!this.followDataPromise) {
      this.followDataPromise = this.fetchFollowData().catch(error => {
        this.followDataPromise = null;
        throw error;
      });
    }
    return this.followDataPromise;
  }

  private async fetchFollowData(): Promise<FollowData> {
    const { data, error } = await this.supabase.client
      .from('follows')
      .select('follower_id,following_id')
      .or(`follower_id.eq.${this.userId},following_id.eq.${this.userId}`);

    if (error) throw error;

    const rows = data ?? [];
    const following = [...new Set(rows
      .filter(row => row.follower_id === this.userId)
      .map(row => row.following_id))];

    const followers = [...new Set(rows
      .filter(row => row.following_id === this.userId)
      .map(row => row.follower_id))];

    const friends = following.filter(id => followers.includes(id));
    return { following, followers, friends };
  }

  private async getTargetUserIds(): Promise<string[]> {
    const followData = await this.getFollowData();

    // Amigos: personas con seguimiento mutuo.
    if (this.activeTab === 'friends') return followData.friends;

    // Siguiendo: todas las personas a las que sigo (incluidas las mutuas).
    if (this.activeTab === 'following') return followData.following;

    // Para ti: tu propia actividad + perfiles públicos que todavía no sigues,
    // ordenados por afinidad de gustos cuando hay datos.
    const { data, error } = await this.supabase.client
      .from('profiles')
      .select('id')
      .eq('is_private', false)
      .neq('id', this.userId)
      .limit(250);

    if (error) throw error;

    const excluded = new Set(followData.following);
    const candidates = (data ?? [])
      .map(profile => profile.id)
      .filter(id => !excluded.has(id));

    const ranked = await this.rankUsersByTaste(candidates);
    return [this.userId, ...ranked];
  }

  private async rankUsersByTaste(candidateIds: string[]): Promise<string[]> {
    if (!candidateIds.length) return [];

    const { data: mine, error: mineError } = await this.supabase.client
      .from('content_reviews')
      .select('content_source,content_type,content_id')
      .eq('user_id', this.userId);

    if (mineError) throw mineError;

    const myTaste = new Set((mine ?? []).map(review =>
      `${review.content_source}|${review.content_type}|${review.content_id}`
    ));

    if (!myTaste.size) return candidateIds;

    const { data: others, error: othersError } = await this.supabase.client
      .from('content_reviews')
      .select('user_id,content_source,content_type,content_id')
      .in('user_id', candidateIds);

    if (othersError) throw othersError;

    const scores = new Map<string, number>();
    for (const review of others ?? []) {
      const key = `${review.content_source}|${review.content_type}|${review.content_id}`;
      if (myTaste.has(key)) {
        scores.set(review.user_id, (scores.get(review.user_id) ?? 0) + 1);
      }
    }

    return [...candidateIds].sort((a, b) =>
      (scores.get(b) ?? 0) - (scores.get(a) ?? 0)
    );
  }

  private async loadSuggestedProfiles(): Promise<void> {
    try {
      const followData = await this.getFollowData();
      const excluded = new Set([this.userId, ...followData.following]);

      const { data, error } = await this.supabase.client
        .from('profiles')
        .select('id')
        .eq('is_private', false)
        .neq('id', this.userId)
        .limit(250);

      if (error) throw error;

      const candidates = (data ?? [])
        .map(profile => profile.id)
        .filter(id => !excluded.has(id));

      const rankedIds = await this.rankUsersByTaste(candidates);

      if (!rankedIds.length) {
        this.suggestedProfiles = [];
        this.suggestionsLoaded = true;
        return;
      }

      const { data: profiles, error: profilesError } = await this.supabase.client
        .from('profiles')
        .select('id,username,display_name,avatar_url,is_private')
        .in('id', rankedIds.slice(0, 8));

      if (profilesError) throw profilesError;

      const profileMap = new Map<string, FeedProfile>(
        (profiles ?? []).map(profile => [profile.id, profile as FeedProfile])
      );

      this.suggestedProfiles = rankedIds
        .slice(0, 8)
        .map(id => profileMap.get(id))
        .filter((profile): profile is FeedProfile => !!profile)
        .map(profile => ({ ...profile, sharedTasteCount: 0 }));
      this.suggestionsLoaded = true;
    } catch (error) {
      console.error('Error cargando personas recomendadas:', error);
      this.suggestedProfiles = [];
    }
  }

  async followSuggested(profile: SuggestedProfile): Promise<void> {
    if (this.followingProfileIds.has(profile.id)) return;

    this.followingProfileIds.add(profile.id);
    this.cdr.markForCheck();

    try {
      const { error } = await this.supabase.client
        .from('follows')
        .insert({ follower_id: this.userId, following_id: profile.id });

      if (error) throw error;

      // Se invalida la caché de seguimiento para que "Para ti" excluya ya a la nueva persona.
      this.followDataPromise = null;
      this.suggestedProfiles = this.suggestedProfiles.filter(item => item.id !== profile.id);
      this.cdr.markForCheck();
    } catch (error) {
      this.followingProfileIds.delete(profile.id);
      console.error('Error siguiendo perfil recomendado:', error);
      this.errorMessage = 'No se ha podido seguir este perfil. Inténtalo de nuevo.';
      this.cdr.markForCheck();
    }
  }

  private async loadRecentFriendPosts(): Promise<void> {
    this.recentFriendPosts = [];
    this.recentFriendsError = false;
    try {
      const { friends } = await this.getFollowData();
      if (!friends.length) return;

      const [{ data: profiles, error: profilesError }, { data: posts, error: postsError }] =
        await Promise.all([
          this.supabase.client.from('profiles')
            .select('id,username,display_name,avatar_url')
            .in('id', friends),
          this.supabase.client.from('posts')
            .select('id,user_id,image_url,content,created_at,is_public')
            .in('user_id', friends)
            .eq('is_public', true)
            .not('image_url', 'is', null)
            .neq('image_url', '')
            .order('created_at', { ascending: false })
            .limit(30)
        ]);

      if (profilesError) throw profilesError;
      if (postsError) throw postsError;

      const profileMap = new Map<string, FeedProfile>(
        (profiles ?? []).map(profile => [profile.id, profile as FeedProfile])
      );

      this.recentFriendPosts = (posts ?? [])
        .map(post => {
          const profile = profileMap.get(post.user_id);
          if (typeof post.image_url !== 'string' || !post.image_url.trim() || !profile) return null;
          return {
            id: post.id,
            image_url: post.image_url,
            content: post.content,
            created_at: post.created_at,
            profile
          } satisfies RecentFriendPost;
        })
        .filter((post): post is RecentFriendPost => post !== null)
        .slice(0, 8);
    } catch (error) {
      console.warn('No se pudo cargar la actividad reciente de amistades:', error);
      this.recentFriendsError = true;
    } finally {
      this.cdr.markForCheck();
    }
  }

  // ---------------- Feed principal ----------------

  /**
   * Comunidades: publicaciones reales (tabla club_posts) de los clubs a los
   * que perteneces como miembro o creador. Es una consulta propia: no comparte
   * pool de perfiles públicos con el resto de pestañas.
   */
  private async loadCommunityFeed(isCurrentRequest: () => boolean): Promise<void> {
    const [membershipsResult, ownedResult] = await Promise.all([
      this.supabase.client.from('club_members').select('club_id').eq('user_id', this.userId),
      this.supabase.client.from('clubs').select('id').eq('created_by', this.userId)
    ]);

    if (membershipsResult.error) throw membershipsResult.error;
    if (ownedResult.error) throw ownedResult.error;

    const memberClubIds = (membershipsResult.data ?? []).map(row => row.club_id);
    const ownedClubIds = (ownedResult.data ?? []).map(club => club.id);
    const clubIds = [...new Set([...memberClubIds, ...ownedClubIds])];

    if (!clubIds.length || !isCurrentRequest()) return;

    const { data: clubPosts, error: clubPostsError } = await this.supabase.client
      .from('club_posts')
      .select('id,club_id,user_id,content,image_url,created_at')
      .in('club_id', clubIds)
      .order('created_at', { ascending: false })
      .limit(60);

    if (clubPostsError) throw clubPostsError;
    if (!isCurrentRequest()) return;

    const rows = ((clubPosts ?? []) as ClubPostRow[]).filter(row =>
      (row.content ?? '').trim().length > 0 || !!row.image_url
    );
    if (!rows.length) return;

    const authorIds = [...new Set(rows.map(row => row.user_id))];
    const { data: profiles, error: profilesError } = await this.supabase.client
      .from('profiles')
      .select('id,username,display_name,avatar_url,is_private')
      .in('id', authorIds);

    if (profilesError) throw profilesError;
    if (!isCurrentRequest()) return;

    const profileMap = new Map<string, FeedProfile>(
      (profiles ?? []).map(profile => [profile.id, profile as FeedProfile])
    );

    const items: FeedItem[] = rows.map(row => ({
      id: row.id,
      type: 'post',
      user_id: row.user_id,
      created_at: row.created_at,
      created_at_es: row.created_at ? formatRelativeTimeSpanish(row.created_at) : '',
      content: row.content,
      image_url: row.image_url,
      is_public: true,
      isClubPost: true,
      profile: profileMap.get(row.user_id),
      liked: false,
      likeCount: 0,
      commentCount: 0,
      comments: [],
      commentsOpen: false,
      commentDraft: '',
      sendingComment: false
    }));

    if (!isCurrentRequest()) return;
    this.posts = items.slice(0, 100);
  }

  async loadFeed(): Promise<void> {
    if (!this.userId) {
      this.posts = [];
      this.loading = false;
      this.cdr.markForCheck();
      return;
    }

    const requestId = ++this.feedRequestId;
    const requestTab = this.activeTab;
    const isCurrentRequest = (): boolean => requestId === this.feedRequestId;

    this.loading = true;
    this.errorMessage = '';
    this.statusMessage = '';
    // Al cambiar de pestaña se vacía el feed: nunca se mantienen en pantalla
    // los posts de la pestaña anterior mientras llega el nuevo contenido.
    this.posts = [];
    this.cdr.markForCheck();

    try {
      // El rail de personas es común a todas las pestañas.
      if (!this.suggestionsLoaded) {
        await this.loadSuggestedProfiles();
        if (!isCurrentRequest()) return;
      }

      // Comunidades: feed propio de publicaciones de tus clubs.
      if (requestTab === 'communities') {
        await this.loadCommunityFeed(isCurrentRequest);
        return;
      }

      const userIds = await this.getTargetUserIds();
      if (!isCurrentRequest()) return;

      if (!userIds.length) {
        this.posts = [];
        return;
      }

      const postsQuery = this.supabase.client
        .from('posts')
        .select('id,user_id,content,image_url,content_source,content_type,content_id,is_public,created_at')
        .in('user_id', userIds)
        .eq('is_public', true);

      const listsQuery = this.supabase.client
        .from('user_lists')
        .select('id,user_id,name,description,is_public,created_at,updated_at')
        .in('user_id', userIds)
        .eq('is_public', true);

      const [profilesResult, postsResult, reviewsResult, listsResult] =
        await Promise.all([
          this.supabase.client.from('profiles')
            .select('id,username,display_name,avatar_url,is_private')
            .in('id', userIds),
          postsQuery.order('created_at', { ascending: false }).limit(60),
          this.supabase.client.from('content_reviews')
            .select('id,user_id,content_source,content_type,content_id,rating,review_text,created_at,updated_at')
            .in('user_id', userIds)
            .order('created_at', { ascending: false })
            .limit(60),
          listsQuery.order('created_at', { ascending: false }).limit(40)
        ]);

      if (profilesResult.error) throw profilesResult.error;
      if (postsResult.error) throw postsResult.error;
      if (reviewsResult.error) throw reviewsResult.error;
      if (listsResult.error) throw listsResult.error;

      const profileMap = new Map<string, FeedProfile>(
        (profilesResult.data ?? []).map(profile => [profile.id, profile as FeedProfile])
      );

      const visiblePosts = (postsResult.data ?? []).filter(post => post.is_public === true);
      const visibleReviews = reviewsResult.data ?? [];
      const visibleLists = (listsResult.data ?? []).filter(list => list.is_public === true);

      const postIds = visiblePosts.map(post => post.id);
      let likes: any[] = [];
      let rawComments: any[] = [];

      if (postIds.length) {
        const [likesResult, commentsResult] = await Promise.all([
          this.supabase.client.from('post_likes')
            .select('post_id,user_id')
            .in('post_id', postIds),
          this.supabase.client.from('post_comments')
            .select('id,post_id,user_id,content,created_at')
            .in('post_id', postIds)
            .order('created_at', { ascending: true })
        ]);

        if (likesResult.error) throw likesResult.error;
        if (commentsResult.error) throw commentsResult.error;
        likes = likesResult.data ?? [];
        rawComments = commentsResult.data ?? [];
      }

      const commentUserIds = [...new Set(rawComments.map(comment => comment.user_id))];
      const commentProfiles = new Map<string, FeedProfile>();
      if (commentUserIds.length) {
        const { data, error } = await this.supabase.client
          .from('profiles')
          .select('id,username,display_name,avatar_url')
          .in('id', commentUserIds);
        if (error) throw error;
        for (const profile of data ?? []) {
          commentProfiles.set(profile.id, profile as FeedProfile);
        }
      }

      const items: FeedItem[] = [];

      for (const post of visiblePosts) {
        const comments: FeedComment[] = rawComments
          .filter(comment => comment.post_id === post.id)
          .map(comment => ({
            ...comment,
            profile: commentProfiles.get(comment.user_id)
          } as FeedComment));

        items.push({
          ...post,
          type: 'post',
          profile: profileMap.get(post.user_id),
          liked: likes.some(like => like.post_id === post.id && like.user_id === this.userId),
          likeCount: likes.filter(like => like.post_id === post.id).length,
          commentCount: comments.length,
          comments,
          commentsOpen: false,
          commentDraft: '',
          sendingComment: false,
          created_at_es: post.created_at ? formatRelativeTimeSpanish(post.created_at) : ''
        });
      }

      for (const review of visibleReviews) {
        items.push({
          id: `review-${review.id}`,
          type: 'review',
          user_id: review.user_id,
          created_at: review.created_at || review.updated_at,
          profile: profileMap.get(review.user_id),
          content_source: review.content_source,
          content_type: review.content_type,
          content_id: review.content_id,
          rating: Number(review.rating),
          review_text: review.review_text,
          title: this.contentLabel(review.content_type, review.content_id)
        });
      }

      for (const list of visibleLists) {
        items.push({
          id: `list-${list.id}`,
          type: 'list',
          user_id: list.user_id,
          created_at: list.created_at,
          profile: profileMap.get(list.user_id),
          title: list.name,
          listName: list.name,
          description: list.description,
          is_public: list.is_public
        });
      }

      items.sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      // La cabecera comparte `hace {{ created_at_es }}` para todos los tipos;
      // las publicaciones ya lo traen calculado y aquí se completa el resto.
      for (const item of items) {
        if (!item.created_at_es && item.created_at) {
          item.created_at_es = formatRelativeTimeSpanish(item.created_at);
        }
      }

      if (!isCurrentRequest()) return;

      this.posts = items.slice(0, 100);
      await this.enrichReviewTitles();

      if (!isCurrentRequest()) return;
    } catch (error) {
      console.error('Error cargando la actividad de Byeolbox:', error);
      if (!isCurrentRequest()) return;
      this.errorMessage = 'No hemos podido cargar la actividad. Comprueba los permisos de Supabase y vuelve a intentarlo.';
      this.posts = [];
    } finally {
      if (isCurrentRequest()) {
        this.loading = false;
        this.cdr.markForCheck();
      }
    }
  }

  private async enrichReviewTitles(): Promise<void> {
    const contentItems = this.posts.filter(item =>
      (item.type === 'review' || item.type === 'favorite') && item.content_id
    );

    const tmdbItems = contentItems.filter(item => item.content_source === 'tmdb');
    const communityItems = contentItems.filter(item => item.content_source === 'community');

    await Promise.all(tmdbItems.map(async item => {
      try {
        const type = item.content_type === 'tv' || item.content_type === 'anime' ? 'tv' : 'movie';
        const details = await this.tmdb.getDetails(Number(item.content_id), type);
        item.title = details?.title || details?.name || item.title;
        item.posterUrl = details?.poster_path ? this.tmdb.getPoster(details.poster_path) : null;
      } catch {
        // Si TMDB no responde, se conserva la información existente.
      }
    }));

    if (communityItems.length) {
      try {
        const ids = [...new Set(communityItems.map(item => item.content_id!).filter(Boolean))];
        const { data, error } = await this.supabase.client
          .from('community_catalog_items')
          .select('id,title,poster_url,content_type,tmdb_id')
          .in('id', ids);

        if (error) throw error;

        const catalogMap = new Map((data ?? []).map(row => [row.id, row]));
        await Promise.all(communityItems.map(async item => {
          const catalogItem = catalogMap.get(item.content_id!);
          if (!catalogItem) return;
          item.title = catalogItem.title || item.title;
          item.posterUrl = this.resolveCommunityPoster(catalogItem.poster_url);

          if (!item.posterUrl && catalogItem.tmdb_id) {
            try {
              const type = catalogItem.content_type === 'movie' ? 'movie' : 'tv';
              const details = await this.tmdb.getDetails(Number(catalogItem.tmdb_id), type);
              if (details?.poster_path) item.posterUrl = this.tmdb.getPoster(details.poster_path);
            } catch {
              // La ficha conserva el título aunque TMDB no devuelva imagen.
            }
          }
        }));
      } catch (error) {
        console.warn('No se pudieron enriquecer las fichas de la comunidad:', error);
      }
    }
  }

  private contentLabel(type: string, id: string): string {
    const labels: Record<string, string> = {
      movie: 'Película',
      tv: 'Serie',
      anime: 'Anime',
      book: 'Libro',
      music: 'Música',
      skincare: 'Cuidado de la piel',
      fashion: 'Moda y estilo',
      travel: 'Viajes'
    };
    return `${labels[type] ?? 'Contenido'} · ${id}`;
  }

  // ---------------- Navegación de tarjetas ----------------

  getContentRoute(post: FeedItem): string[] | null {
    if (!post.content_id) return null;

    if (
      post.content_source === 'tmdb' &&
      (post.content_type === 'movie' || post.content_type === 'tv') &&
      /^\d+$/.test(post.content_id)
    ) {
      return ['/contenido', post.content_type, post.content_id];
    }

    if (post.content_source === 'community') {
      return ['/ficha-comunidad', post.content_id];
    }

    return null;
  }

  openReviewCard(event: MouseEvent | KeyboardEvent, post: FeedItem): void {
    if (post.type !== 'review') return;

    const target = event.target;
    if (target instanceof Element && target.closest('a, button, input, textarea, select, [contenteditable="true"]')) {
      return;
    }

    if (event instanceof KeyboardEvent && event.repeat) return;

    const route = this.getContentRoute(post);
    if (!route) return;

    if (event instanceof KeyboardEvent) event.preventDefault();
    void this.router.navigate(route, {
      state: { breadcrumbParent: { label: 'Inicio', url: '/home' } }
    });
  }

  onReviewCardKeydown(event: KeyboardEvent, post: FeedItem): void {
    if (event.target !== event.currentTarget) return;
    if (event.key !== 'Enter' && event.key !== ' ') return;
    this.openReviewCard(event, post);
  }

  getProfileRoute(post: FeedItem): string[] | null {
    const profileUserId = post.user_id?.trim();
    return profileUserId ? ['/profile', profileUserId] : null;
  }

  isFeaturePost(post: FeedItem): boolean {
    return (post.type === 'review' && !!post.posterUrl && (post.review_text?.trim().length ?? 0) >= 180) ||
      (post.type === 'list' && (post.description?.trim().length ?? 0) >= 220);
  }

  getCategoryRoute(category: any): string[] {
    const value = `${category?.slug ?? ''} ${category?.name ?? ''}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    const spanishName = normalizeCategoryName(category?.slug ?? category?.name ?? '');

    const routeSlugs = ['pelicula', 'cine', 'film', 'peliculas_series', 'película', 'películas', 'serie', 'series', 'tv'];
    if (routeSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/peliculas-series'];
    }

    const bookSlugs = ['libro', 'libros', 'lectura', 'book'];
    if (bookSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'libros'];
    }

    const musicSlugs = ['musica', 'music'];
    if (musicSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'musica'];
    }

    const skincareSlugs = ['skincare', 'cuidado_piel', 'cuidado de la piel'];
    if (skincareSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'skincare'];
    }

    const bellezaSlugs = ['belleza', 'beauty', 'maquillaje'];
    if (bellezaSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'belleza'];
    }

    const modaSlugs = ['moda', 'estilo', 'fashion', 'ropa'];
    if (modaSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'moda-estilo'];
    }

    const viajesSlugs = ['viaje', 'viajes', 'travel', 'turismo'];
    if (viajesSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'viajes'];
    }

    const animeSlugs = ['anime'];
    if (animeSlugs.some(s => spanishName.includes(s) || value.includes(s))) {
      return ['/catalogo-dinamico', 'anime'];
    }

    return ['/catalogo-dinamico', category?.slug || 'libros'];
  }

  // ---------------- Módulos de descubrimiento (en desarrollo) ----------------

  private async loadModule(
    module: DiscoveryModule,
    query: () => Promise<{ data: any[] | null; error: any }>,
    map?: (row: any) => any
  ): Promise<void> {
    module.loading = true;
    try {
      const { data, error } = await query();
      if (error) throw error;
      module.items = (data ?? []).map(row => (map ? map(row) : row));
      module.error = null;
    } catch (error) {
      console.warn(`No se pudo cargar el módulo ${module.id}:`, error);
      module.items = [];
      module.error = 'No disponible ahora';
    } finally {
      module.loaded = true;
      module.loading = false;
      this.cdr.markForCheck();
    }
  }

  private loadPeopleModule(): Promise<void> {
    return this.loadModule(this.peopleModule, async () =>
      this.supabase.client
        .from('profiles')
        .select('id,username,display_name,avatar_url')
        .eq('is_private', false)
        .neq('id', this.userId)
        .limit(12)
    );
  }

  private loadCommunitiesModule(): Promise<void> {
    return this.loadModule(this.communitiesModule, async () =>
      this.supabase.client
        .from('community_catalog_items')
        .select('id,title,poster_url,content_type')
        .limit(6)
    );
  }

  private loadTrendsModule(): Promise<void> {
    if (!this.myCategories.length) {
      this.trendsModule.loaded = true;
      return Promise.resolve();
    }
    const categorySlugs = this.myCategories.slice(0, 3).map(c => c.slug);
    return this.loadModule(this.trendsModule, async () =>
      this.supabase.client
        .from('community_catalog_items')
        .select('id,title,poster_url,created_at')
        .in('category_slug', categorySlugs)
        .order('created_at', { ascending: false })
        .limit(6)
    );
  }

  private loadListsModule(): Promise<void> {
    return this.loadModule(this.listsModule, async () =>
      this.supabase.client
        .from('user_lists')
        .select('id,user_id,name,description,is_public')
        .eq('is_public', true)
        .limit(6)
    );
  }

  /**
   * Intercala publicaciones y módulos de descubrimiento.
   * La plantilla actual sigue renderizando `posts` directamente; este método
   * deja lista la secuencia para la nueva home modular.
   */
  getFeedItems(): Array<{ type: 'post'; post: FeedItem } | { type: 'module'; key: string; items: any[] }> {
    const result: Array<{ type: 'post'; post: FeedItem } | { type: 'module'; key: string; items: any[] }> = [];
    const moduleOrder = this.getModuleOrder(this.activeTab);
    const modules: Record<string, DiscoveryModule> = {
      people: this.peopleModule,
      discoveries: this.discoveriesModule,
      communities: this.communitiesModule,
      trends: this.trendsModule,
      lists: this.listsModule
    };

    const postCount = this.posts.length;
    const step = postCount > 0 ? Math.max(1, Math.ceil(postCount / (moduleOrder.length + 1))) : 1;
    const modulePositions = new Set<number>();
    for (let i = step; i < postCount; i += step) modulePositions.add(i);

    let moduleIndex = 0;
    for (let i = 0; i < postCount; i++) {
      result.push({ type: 'post', post: this.posts[i] });
      if (modulePositions.has(i) && moduleIndex < moduleOrder.length) {
        const key = moduleOrder[moduleIndex++];
        result.push({ type: 'module', key, items: (modules[key]?.items ?? []).slice(0, 4) });
      }
    }
    while (moduleIndex < moduleOrder.length) {
      const key = moduleOrder[moduleIndex++];
      result.push({ type: 'module', key, items: (modules[key]?.items ?? []).slice(0, 4) });
    }
    return result;
  }

  private getModuleOrder(tab: FeedTab): string[] {
    switch (tab) {
      case 'communities': return ['communities', 'discoveries'];
      case 'forYou': return ['people', 'discoveries'];
      case 'following':
      case 'friends': return ['people'];
      default: return [];
    }
  }

  // ---------------- Compositor ----------------

  async createPost(): Promise<void> {
    const content = this.newPostContent.trim();
    if (!content || this.posting) return;

    this.posting = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    try {
      const { error } = await this.supabase.client
        .from('posts')
        .insert({ user_id: this.userId, content, is_public: true });

      if (error) throw error;

      this.newPostContent = '';
      this.showComposer = false;
      // Tus publicaciones viven en tu portada "Para ti": si estabas en un
      // filtro curado, volvemos a ella para que la nueva publicación sea visible.
      if (this.activeTab !== 'forYou') {
        this.activeTab = 'forYou';
      }
      await this.loadFeed();
    } catch (error) {
      console.error('Error creando publicación:', error);
      this.errorMessage = 'No se ha podido publicar. Revisa los permisos de la tabla posts.';
    } finally {
      this.posting = false;
      this.cdr.markForCheck();
    }
  }

  // ---------------- Interacciones ----------------

  async toggleLike(post: FeedItem): Promise<void> {
    if (post.type !== 'post') return;

    const wasLiked = !!post.liked;
    post.liked = !wasLiked;
    post.likeCount = (post.likeCount ?? 0) + (wasLiked ? -1 : 1);
    this.cdr.markForCheck();

    try {
      if (wasLiked) {
        await this.supabase.client.from('post_likes').delete().eq('post_id', post.id).eq('user_id', this.userId);
      } else {
        await this.supabase.client.from('post_likes').insert({ post_id: post.id, user_id: this.userId });
      }
    } catch (error) {
      post.liked = wasLiked;
      post.likeCount = (post.likeCount ?? 0) + (wasLiked ? 1 : -1);
      console.error('Error actualizando me gusta:', error);
      this.errorMessage = 'No se ha podido actualizar el me gusta.';
    } finally {
      this.cdr.markForCheck();
    }
  }

  toggleComments(post: FeedItem): void {
    if (post.type !== 'post') return;
    post.commentsOpen = !post.commentsOpen;
    this.cdr.markForCheck();
  }

  async addComment(post: FeedItem): Promise<void> {
    if (post.type !== 'post') return;
    const content = (post.commentDraft ?? '').trim();
    if (!content || post.sendingComment) return;

    post.sendingComment = true;
    this.cdr.markForCheck();

    try {
      const { data, error } = await this.supabase.client
        .from('post_comments')
        .insert({ post_id: post.id, user_id: this.userId, content })
        .select('id,post_id,user_id,content,created_at')
        .single();

      if (error) throw error;

      const { data: profile } = await this.supabase.client
        .from('profiles')
        .select('id,username,display_name,avatar_url')
        .eq('id', this.userId)
        .maybeSingle();

      post.comments = post.comments ?? [];
      post.comments.push({ ...(data as any), profile: (profile as FeedProfile) ?? undefined });
      post.commentCount = post.comments.length;
      post.commentDraft = '';
    } catch (error) {
      console.error('Error añadiendo comentario:', error);
      this.errorMessage = 'No se ha podido publicar el comentario.';
    } finally {
      post.sendingComment = false;
      this.cdr.markForCheck();
    }
  }

  sharePost(post: FeedItem): void {
    const shareUrl = `${window.location.origin}${window.location.pathname}#post-${post.id}`;
    const sharedTitle = post.type === 'review' && post.title ? `: ${post.title}` : '';
    const shareData = {
      title: post.type === 'review' ? `Reseña en Byeolbox${sharedTitle}` : 'Byeolbox',
      text: post.type === 'review' ? `Mira esta reseña${sharedTitle} en Byeolbox` : 'Mira esta publicación en Byeolbox',
      url: shareUrl
    };

    try {
      if (navigator.share) {
        void navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(shareUrl);
        this.statusMessage = '¡Enlace de la publicación copiado!';
        this.errorMessage = '';
      } else {
        this.statusMessage = '';
        this.errorMessage = 'Tu navegador no permite compartir este enlace.';
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Error compartiendo publicación:', error);
      }
    }

    this.cdr.markForCheck();
  }

  trackPost(_index: number, post: FeedItem): string {
    return post.id;
  }

  // ---------------- Textos de estado vacío ----------------

  get emptyTitle(): string {
    if (this.activeTab === 'following') return 'Todavía no hay actividad de las personas que sigues';
    if (this.activeTab === 'friends') return 'Aún no hay actividad de tus amigos';
    if (this.activeTab === 'communities') return 'Todavía no hay publicaciones en tus comunidades';
    return 'Aún no hay recomendaciones para mostrar';
  }

  get emptyDescription(): string {
    if (this.activeTab === 'following' || this.activeTab === 'friends') return 'Cuando las personas de tu comunidad compartan algo, aparecerá aquí.';
    if (this.activeTab === 'communities') return 'Únete a comunidades en Explorar y sus publicaciones aparecerán aquí.';
    return 'Valora películas, series, libros o música para encontrar personas con gustos parecidos.';
  }
}
