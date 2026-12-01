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

type FeedTab = 'forYou' | 'following' | 'friends' | 'mine';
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

interface FeedItem {
  id: string;
  type: ActivityType;
  user_id: string;
  created_at: string;
  profile?: FeedProfile;

  // Publicación
  content?: string | null;
  image_url?: string | null;
  content_source?: string | null;
  content_type?: string | null;
  content_id?: string | null;
  is_public?: boolean;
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
  description?: string | null;
  listName?: string;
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
  myCategories: any[] = [];

  email = '';
  userId = '';
  activeTab: FeedTab = 'forYou';
  posts: FeedItem[] = [];
  suggestedProfiles: SuggestedProfile[] = [];
  followingProfileIds = new Set<string>();
  loading = true;
  posting = false;
  showComposer = false;
  newPostContent = '';
  errorMessage = '';
  fallbackAvatar = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 80 80%22%3E%3Crect width=%2280%22 height=%2280%22 rx=%2240%22 fill=%22%23efe3f3%22/%3E%3Ccircle cx=%2240%22 cy=%2230%22 r=%2215%22 fill=%22%23b994c4%22/%3E%3Cpath d=%22M12 78c3-18 14-27 28-27s25 9 28 27%22 fill=%22%23845a91%22/%3E%3C/svg%3E';
  loadingCategories = true;

  get emptyTitle(): string {
    if (this.activeTab === 'following') return 'Todavía no hay actividad de las personas que sigues';
    if (this.activeTab === 'friends') return 'Aún no hay actividad de tus amigos';
    if (this.activeTab === 'mine') return 'Todavía no has compartido nada';
    return 'Aún no hay recomendaciones para mostrar';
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
  get emptyDescription(): string {
    if (this.activeTab === 'mine') return 'Cuando publiques, reseñes, crees listas o guardes favoritos, aparecerán aquí.';
    if (this.activeTab === 'following' || this.activeTab === 'friends') return 'Cuando las personas de tu comunidad compartan algo, aparecerá aquí.';
    return 'Valora películas, series, libros o música para encontrar personas con gustos parecidos.';
  }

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
      this.cdr.markForCheck();
      await Promise.all([this.loadMyCategories(), this.loadFeed()]);
    } catch (error) {
      console.error('Error inicializando Inicio:', error);
      this.errorMessage = 'No se ha podido iniciar la página.';
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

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
    } catch (error) {
      console.error('Error cargando los intereses de Inicio:', error);
      this.myCategories = [];
    } finally {
      this.loadingCategories = false;
      this.cdr.markForCheck();
    }
  }

  async changeTab(tab: FeedTab): Promise<void> {
    if (this.activeTab === tab) return;
    this.activeTab = tab;
    this.cdr.markForCheck();
    await this.loadFeed();
  }

  private async getFollowData(): Promise<{ following: string[]; followers: string[]; friends: string[] }> {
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

    if (this.activeTab === 'mine') return [this.userId];

    if (this.activeTab === 'friends') return followData.friends;

    if (this.activeTab === 'following') {
      // Siguiendo = sigo a esa persona, pero no me sigue de vuelta.
      return followData.following.filter(id => !followData.followers.includes(id));
    }

    // Para ti: perfiles públicos que no sigo y que no son mi propio perfil.
    const { data, error } = await this.supabase.client
      .from('profiles')
      .select('id')
      .eq('is_private', false)
      .neq('id', this.userId)
      .limit(250);

    if (error) throw error;

    const excluded = new Set([this.userId, ...followData.following]);
    const candidates = (data ?? [])
      .map(profile => profile.id)
      .filter(id => !excluded.has(id));

    return await this.rankUsersByTaste(candidates);
  }

  private async rankUsersByTaste(candidateIds: string[]): Promise<string[]> {
    if (!candidateIds.length) return [];

    // La afinidad inicial se calcula comparando los contenidos que ambos habéis reseñado.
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
        return;
      }

      const { data: profiles, error: profilesError } = await this.supabase.client
        .from('profiles')
        .select('id,username,display_name,avatar_url,is_private')
        .in('id', rankedIds.slice(0, 8));

      if (profilesError) throw profilesError;

      const profileMap = new Map(
        (profiles ?? []).map(profile => [profile.id, profile as FeedProfile])
      );

      // Keep the affinity ranking returned by rankUsersByTaste.
      this.suggestedProfiles = rankedIds
        .slice(0, 8)
        .map(id => profileMap.get(id))
        .filter((profile): profile is FeedProfile => !!profile)
        .map(profile => ({ ...profile, sharedTasteCount: 0 }));
    } catch (error) {
      console.error('Error cargando personas recomendadas:', error);
      // Recommendations must not prevent the selected feed from loading.
      this.suggestedProfiles = [];
    }
  }

  async loadFeed(): Promise<void> {
    if (!this.userId) {
      this.loading = false;
      this.cdr.markForCheck();
      return;
    }

    this.loading = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    try {
      // La columna "Personas para ti" es común a todas las pestañas.
      // Se carga aparte del feed para que nunca desaparezca en Siguiendo,
      // Amigos o Mi actividad.
      await this.loadSuggestedProfiles();

      const userIds = await this.getTargetUserIds();

      if (!userIds.length) {
        this.posts = [];
        return;
      }

      const isMine = this.activeTab === 'mine';

      const [profilesResult, postsResult, reviewsResult, listsResult, favoritesResult] =
        await Promise.all([
          this.supabase.client
            .from('profiles')
            .select('id,username,display_name,avatar_url,is_private')
            .in('id', userIds),

          this.supabase.client
            .from('posts')
            .select('id,user_id,content,image_url,content_source,content_type,content_id,is_public,created_at')
            .in('user_id', userIds)
            .order('created_at', { ascending: false })
            .limit(60),

          this.supabase.client
            .from('content_reviews')
            .select('id,user_id,content_source,content_type,content_id,rating,review_text,created_at,updated_at')
            .in('user_id', userIds)
            .order('created_at', { ascending: false })
            .limit(60),

          this.supabase.client
            .from('user_lists')
            .select('id,user_id,name,description,is_public,created_at,updated_at')
            .in('user_id', userIds)
            .order('created_at', { ascending: false })
            .limit(40),

          isMine
            ? this.supabase.client
                .from('content_favorites')
                .select('id,user_id,content_source,content_type,content_id,created_at')
                .eq('user_id', this.userId)
                .order('created_at', { ascending: false })
                .limit(40)
            : Promise.resolve({ data: [], error: null })
        ]);

      if (profilesResult.error) throw profilesResult.error;
      if (postsResult.error) throw postsResult.error;
      if (reviewsResult.error) throw reviewsResult.error;
      if (listsResult.error) throw listsResult.error;
      if (favoritesResult.error) throw favoritesResult.error;

      const profileMap = new Map<string, FeedProfile>(
        (profilesResult.data ?? []).map(profile => [profile.id, profile as FeedProfile])
      );

      const visiblePosts = (postsResult.data ?? []).filter(post =>
        isMine ? true : post.is_public === true
      );
      const visibleReviews = reviewsResult.data ?? [];
      const visibleLists = (listsResult.data ?? []).filter(list =>
        isMine || list.is_public === true
      );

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
      let commentProfiles = new Map<string, FeedProfile>();

      if (commentUserIds.length) {
        const { data, error } = await this.supabase.client
          .from('profiles')
          .select('id,username,display_name,avatar_url')
          .in('id', commentUserIds);

        if (error) throw error;
        commentProfiles = new Map((data ?? []).map(profile =>
          [profile.id, profile as FeedProfile]
        ));
      }

      const items: FeedItem[] = [];

      for (const post of visiblePosts) {
        const comments = rawComments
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
          sendingComment: false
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

      if (isMine) {
        for (const favorite of favoritesResult.data ?? []) {
          items.push({
            id: `favorite-${favorite.id}`,
            type: 'favorite',
            user_id: favorite.user_id,
            created_at: favorite.created_at,
            profile: profileMap.get(favorite.user_id),
            content_source: favorite.content_source,
            content_type: favorite.content_type,
            content_id: favorite.content_id,
            title: this.contentLabel(favorite.content_type, favorite.content_id)
          });
        }
      }

      items.sort((a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      this.posts = items.slice(0, 100);
      await this.enrichReviewTitles();
    } catch (error) {
      console.error('Error cargando la actividad de Byeolbox:', error);
      this.errorMessage = 'No hemos podido cargar la actividad. Comprueba los permisos de Supabase y vuelve a intentarlo.';
      this.posts = [];
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  private contentLabel(type: string, id: string): string {
    const labels: Record<string, string> = {
      movie: 'Película',
      tv: 'Serie',
      anime: 'Anime',
      book: 'Libro',
      music: 'Música',
      skincare: 'Skincare',
      fashion: 'Moda',
      travel: 'Viaje'
    };
    return `${labels[type] ?? 'Contenido'} · ${id}`;
  }

  private async enrichReviewTitles(): Promise<void> {
    const reviews = this.posts.filter(item =>
      (item.type === 'review' || item.type === 'favorite') &&
      item.content_source === 'tmdb' &&
      item.content_id
    );

    await Promise.all(reviews.map(async item => {
      try {
        const type = item.content_type === 'tv' ? 'tv' : 'movie';
        const details = await this.tmdb.getDetails(Number(item.content_id), type);
        item.title = details?.title || details?.name || item.title;
        item.posterUrl = this.tmdb.getPoster(details?.poster_path ?? null);
      } catch {
        // Si TMDB no responde, se conserva el tipo y el identificador.
      }
    }));
  }

  async followSuggested(profile: SuggestedProfile): Promise<void> {
    if (this.followingProfileIds.has(profile.id)) return;

    this.followingProfileIds.add(profile.id);
    this.cdr.markForCheck();

    try {
      const { error } = await this.supabase.client
        .from('follows')
        .insert({
          follower_id: this.userId,
          following_id: profile.id
        });

      if (error) throw error;

      this.suggestedProfiles = this.suggestedProfiles.filter(item => item.id !== profile.id);
      this.cdr.markForCheck();
    } catch (error) {
      this.followingProfileIds.delete(profile.id);
      console.error('Error siguiendo perfil recomendado:', error);
      this.errorMessage = 'No se ha podido seguir este perfil. Inténtalo de nuevo.';
      this.cdr.markForCheck();
    }
  }

  async createPost(): Promise<void> {
    const content = this.newPostContent.trim();
    if (!content || this.posting) return;

    this.posting = true;
    this.errorMessage = '';
    this.cdr.markForCheck();

    try {
      const { error } = await this.supabase.client.from('posts').insert({
        user_id: this.userId,
        content,
        is_public: true
      });

      if (error) throw error;

      this.newPostContent = '';
      this.showComposer = false;
      this.activeTab = 'mine';
      await this.loadFeed();
    } catch (error) {
      console.error('Error creando publicación:', error);
      this.errorMessage = 'No se ha podido publicar. Revisa los permisos de la tabla posts.';
    } finally {
      this.posting = false;
      this.cdr.markForCheck();
    }
  }

  async toggleLike(post: FeedItem): Promise<void> {
    if (post.type !== 'post' || !post.liked) {
      if (post.type !== 'post') return;
    }

    const wasLiked = !!post.liked;
    post.liked = !wasLiked;
    post.likeCount = (post.likeCount ?? 0) + (wasLiked ? -1 : 1);
    this.cdr.markForCheck();

    try {
      if (wasLiked) {
        const { error } = await this.supabase.client.from('post_likes')
          .delete().eq('post_id', post.id).eq('user_id', this.userId);
        if (error) throw error;
      } else {
        const { error } = await this.supabase.client.from('post_likes')
          .insert({ post_id: post.id, user_id: this.userId });
        if (error) throw error;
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
      const { data, error } = await this.supabase.client.from('post_comments')
        .insert({ post_id: post.id, user_id: this.userId, content })
        .select('id,post_id,user_id,content,created_at')
        .single();

      if (error) throw error;

      const { data: profile } = await this.supabase.client.from('profiles')
        .select('id,username,display_name,avatar_url')
        .eq('id', this.userId)
        .maybeSingle();

      post.comments ??= [];
      post.comments.push({
        ...data,
        profile: profile as FeedProfile | undefined
      });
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


  async sharePost(post: FeedItem): Promise<void> {
    const shareUrl = `${window.location.origin}${window.location.pathname}#post-${post.id}`;
    const shareData = {
      title: 'Byeolbox',
      text: 'Mira esta publicación en Byeolbox',
      url: shareUrl
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        this.errorMessage = '¡Enlace de la publicación copiado!';
      } else {
        this.errorMessage = 'Tu navegador no permite compartir este enlace.';
      }
    } catch (error) {
      // Cerrar el diálogo de compartir no es un error para el usuario.
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('Error compartiendo publicación:', error);
      }
    }

    this.cdr.markForCheck();
  }

  trackPost(_index: number, post: FeedItem): string {
    return post.id;
  }
}
