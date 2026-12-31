import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';

import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import { ProfileService, UserProfile } from '../../services/profile.service';

import { SupabaseService } from '../../services/supabase.service';
import { AvatarService } from '../../services/avatar.service';
import { TmdbService } from '../../services/tmdb.service';
import { CommunityCatalogService } from '../../services/community-catalog.service';
import { ReviewsService, ContentReview } from '../../services/reviews.service';
import { CategoriesService, Category } from '../../services/categories.service';
import { UserPreferencesService } from '../../services/user-preferences.service';
import { formatCountSpanish } from '../../services/category.service';
import { IdentityHeader } from '../../layout/identity-header/identity-header';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';

type SocialListType = 'followers' | 'following' | 'friends';
type ProfileActivityKind = 'post' | 'review' | 'list' | 'favorite';
type StatState = 'loading' | 'available' | 'empty' | 'error';

interface ProfileActivity {
  id: string;
  kind: ProfileActivityKind;
  created_at: string;
  content?: string | null;
  image_url?: string | null;
  likeCount?: number;
  commentCount?: number;
  listName?: string;
  description?: string | null;
  review?: ContentReview & { displayTitle: string; displayImage: string | null };
  favoriteTitle?: string;
  favoriteImage?: string | null;
}

interface ActivityContentDisplay {
  displayTitle: string;
  displayImage: string | null;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, IdentityHeader],
  templateUrl: './profile.html',
  styleUrl: './profile.css',
})
export class Profile implements OnInit, OnDestroy {
  showEditProfile = false;
  private profileService = inject(ProfileService);
  private avatarService = inject(AvatarService);
  private reviewsService = inject(ReviewsService);
  private tmdb = inject(TmdbService);
  private communityCatalog = inject(CommunityCatalogService);
  private supabase = inject(SupabaseService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private changeDetector = inject(ChangeDetectorRef);
  private categoriesService = inject(CategoriesService);
  private preferencesService = inject(UserPreferencesService);
  private breadcrumbs = inject(BreadcrumbsService);

  categories: Category[] = [];
  selectedCategories: number[] = [];
  loadingEditCategories = false;
  birthdayDate = '';

  private routeSubscription?: Subscription;
  private loadRequest = 0;
  private socialRequest = 0;
  currentUserId: string | null = null;
  socialFollowStates: Record<string, boolean> = {};
  socialFollowLoadingIds = new Set<string>();
  profile: UserProfile | null = null;

  isOwnProfile = true;

  myReviews: Array<ContentReview & { displayTitle: string; displayImage: string | null }> = [];
  activity: ProfileActivity[] = [];
  reviewsLoading = false;
  reviewsError = '';

  email = '';
  username = '';
  displayName = '';
  bio = '';
  country = '';
  location = '';
  interestsText = '';
  websiteUrl = '';
  isPrivate = false;
  listsCount = 0;
  favoritesCount = 0;
  reviewsCount = 0;
  listsState: StatState = 'loading';
  favoritesState: StatState = 'loading';
  reviewsState: StatState = 'loading';
  socialState: StatState = 'loading';

  avatarUrl = '';
  selectedFile: File | null = null;
  previewUrl = '';
  coverUrl = '';
  selectedCoverFile: File | null = null;
  coverPreviewUrl = '';
  coverPositionX = 50;
  coverPositionY = 50;
  coverZoom = 1;
  coverZoomPercent = 100;
  coverDragging = false;
  private coverDragPointerId: number | null = null;
  private coverDragLastX = 0;
  private coverDragLastY = 0;
  uploadingCover = false;
  private editSnapshot: {
    username: string; displayName: string; bio: string; country: string;
    location: string; interestsText: string; websiteUrl: string; isPrivate: boolean; selectedCategories: number[]; birthdayDate: string;
  } | null = null;

  loading = false;
  saving = false;
  uploadingAvatar = false;
  followLoading = false;

  followersCount = 0;
  followingCount = 0;
  mutualFriends: UserProfile[] = [];
  isFollowingUser = false;

  socialListType: SocialListType | null = null;
  socialUsers: UserProfile[] = [];
  socialSearch = '';
  socialListLoading = false;
  socialListError = '';

  errorMessage = '';
  successMessage = '';

  get filteredSocialUsers(): UserProfile[] {
    const query = this.socialSearch.trim().toLocaleLowerCase();
    if (!query) return this.socialUsers;

    return this.socialUsers.filter((person) => {
      const name = (person.display_name ?? '').toLocaleLowerCase();
      const username = (person.username ?? '').toLocaleLowerCase();
      return name.includes(query) || username.includes(query);
    });
  }

  ngOnInit(): void {
    this.routeSubscription = this.route.paramMap.subscribe((params) => {
      const requestedId = params.get('id');
      void this.loadProfile(requestedId);
    });
  }

  ngOnDestroy(): void {
    this.routeSubscription?.unsubscribe();

    this.clearImagePreviews();
  }

  async loadProfile(requestedId: string | null): Promise<void> {
    const currentRequest = ++this.loadRequest;
    this.breadcrumbs.setContext({
      routePath: this.router.url.split('?')[0],
      parents: [],
      currentLabel: 'Perfil',
    });

    this.loading = true;
    this.errorMessage = '';
    this.successMessage = '';

    this.profile = null;
    this.email = '';
    this.username = '';
    this.displayName = '';
    this.bio = '';
    this.country = '';
    this.location = '';
    this.interestsText = '';
    this.websiteUrl = '';
    this.isPrivate = false;
    this.listsCount = 0;
    this.favoritesCount = 0;
    this.reviewsCount = 0;
    this.listsState = 'loading';
    this.favoritesState = 'loading';
    this.reviewsState = 'loading';
    this.socialState = 'loading';
    this.avatarUrl = '';
    this.coverUrl = '';

    this.followersCount = 0;
    this.followingCount = 0;
    this.mutualFriends = [];
    this.isFollowingUser = false;

    this.socialListType = null;
    this.socialUsers = [];
    this.socialListError = '';
    this.socialFollowStates = {};
    this.myReviews = [];
    this.activity = [];
    this.reviewsLoading = false;
    this.reviewsError = '';

    this.selectedFile = null;
    this.followLoading = false;
    this.socialFollowLoadingIds.clear();

    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = '';
    }

    try {
      const user = await this.supabase.getCurrentUser();

      if (!user) {
        if (currentRequest !== this.loadRequest) return;
        await this.router.navigate(['/auth/login']);
        return;
      }

      if (currentRequest !== this.loadRequest) return;

      this.currentUserId = user.id;
      this.isOwnProfile = !requestedId || requestedId === user.id;

      if (this.isOwnProfile) {
        this.email = user.email ?? '';
        this.profile = await this.profileService.getMyProfile(user.id);

        if (currentRequest !== this.loadRequest) return;

        this.username = this.profile.username ?? '';
        this.displayName = this.profile.display_name ?? '';
        this.bio = this.profile.bio ?? '';
        this.country = this.profile.country ?? '';
        this.location = this.profile.location ?? '';
        this.interestsText = (this.profile.interests ?? []).join(', ');
        this.websiteUrl = this.profile.website_url ?? '';
        this.birthdayDate = this.profile.birthday_date ?? '';
        this.isPrivate = this.profile.is_private ?? false;
        this.avatarUrl = this.profile.avatar_url ?? '';
        this.coverUrl = this.profile.cover_url ?? '';

      } else {
        if (!requestedId) {
          throw new Error('No se ha indicado el usuario que se quiere consultar.');
        }

        this.profile = await this.profileService.getPublicProfile(requestedId);

        if (currentRequest !== this.loadRequest) return;

        this.username = this.profile.username ?? '';
        this.displayName = this.profile.display_name ?? '';
        this.bio = this.profile.bio ?? '';
        this.country = this.profile.country ?? '';
        this.location = this.profile.location ?? '';
        this.interestsText = (this.profile.interests ?? []).join(', ');
        this.websiteUrl = this.profile.website_url ?? '';
        this.birthdayDate = this.profile.birthday_date ?? '';
        this.isPrivate = this.profile.is_private ?? false;
        this.avatarUrl = this.profile.avatar_url ?? '';
        this.coverUrl = this.profile.cover_url ?? '';
      }

      if (currentRequest !== this.loadRequest) return;

      this.breadcrumbs.setContext({
        routePath: this.router.url.split('?')[0],
        parents: this.isOwnProfile ? [] : [{ label: 'Explorar', url: '/explorar' }],
        currentLabel: this.isOwnProfile ? 'Mi perfil' : (this.displayName || 'Perfil'),
      });

      // El perfil base basta para mostrar el shell. Actividad y datos sociales
      // se cargan en paralelo sin retener la vista inicial.
      this.loading = false;
      this.changeDetector.markForCheck();
      void this.loadProfileActivity(currentRequest);
      void this.loadSupplementalProfileData(this.profile.id, currentRequest);
    } catch (error) {
      if (currentRequest !== this.loadRequest) return;

      console.error('Error al cargar el perfil:', error);
      this.errorMessage = 'No hemos podido cargar este perfil. Inténtalo de nuevo.';
    } finally {
      if (currentRequest === this.loadRequest) {
        this.loading = false;
        this.changeDetector.detectChanges();
      }
    }
  }

  private async loadSupplementalProfileData(profileId: string, request: number): Promise<void> {
    const results = await Promise.allSettled([
      this.profileService.getProfileSocialSummary(profileId),
      this.profileService.getListsCount(profileId),
      this.profileService.getFavoritesCount(profileId),
      this.profileService.getReviewsCount(profileId),
      this.isOwnProfile ? Promise.resolve(null) : this.profileService.isFollowing(profileId)
    ]);
    if (request !== this.loadRequest) return;

    const [socialSummary, lists, favorites, reviews, followState] = results;
    if (socialSummary.status === 'fulfilled') {
      this.followersCount = socialSummary.value.followersCount;
      this.followingCount = socialSummary.value.followingCount;
      this.mutualFriends = socialSummary.value.mutualFriends;
      this.socialState = this.followersCount || this.followingCount ? 'available' : 'empty';
    } else {
      this.socialState = 'error';
      console.warn('No se pudo cargar el resumen social del perfil:', socialSummary.reason);
    }
    if (lists.status === 'fulfilled') {
      this.listsCount = lists.value;
      this.listsState = lists.value ? 'available' : 'empty';
    } else { this.listsState = 'error'; console.warn('No se pudo cargar el contador de listas:', lists.reason); }
    if (favorites.status === 'fulfilled') {
      this.favoritesCount = favorites.value;
      this.favoritesState = favorites.value ? 'available' : 'empty';
    } else { this.favoritesState = 'error'; console.warn('No se pudo cargar el contador de favoritos:', favorites.reason); }
    if (reviews.status === 'fulfilled') {
      this.reviewsCount = reviews.value;
      this.reviewsState = reviews.value ? 'available' : 'empty';
    } else { this.reviewsState = 'error'; console.warn('No se pudo cargar el contador de reseñas:', reviews.reason); }
    if (followState.status === 'fulfilled' && followState.value !== null) {
      this.isFollowingUser = followState.value;
    } else if (followState.status === 'rejected') {
      console.warn('No se pudo consultar el estado de seguimiento:', followState.reason);
    }
    this.changeDetector.markForCheck();
  }

  // =====================================
  // LISTAS SOCIALES
  // =====================================

  async openSocialList(type: SocialListType): Promise<void> {
    if (!this.profile) return;

    // Si se pulsa de nuevo la pestaña activa, cerramos el popup.
    if (this.socialListType === type && !this.socialListLoading) {
      this.closeSocialList();
      return;
    }

    // Identificador para evitar que una consulta antigua
    // sobrescriba la lista que se está mostrando ahora.
    const requestId = ++this.socialRequest;
    const profileId = this.profile.id;

    this.socialListType = type;
    this.socialUsers = [];
    this.socialListError = '';
    this.socialListLoading = true;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const loadPromise =
        type === 'followers'
          ? this.profileService.getFollowers(profileId)
          : type === 'following'
            ? this.profileService.getFollowing(profileId)
            : this.profileService.getMutualFriends(profileId);

      const timeoutPromise = new Promise<UserProfile[]>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(
            new Error(
              'La consulta está tardando demasiado. Comprueba tu conexión e inténtalo de nuevo.',
            ),
          );
        }, 15000);
      });

      const users = await Promise.race([loadPromise, timeoutPromise]);

      if (requestId !== this.socialRequest) return;

      this.socialUsers = users;

      const idsToCheck = users
        .filter((person) => person.id !== this.currentUserId)
        .map((person) => person.id);
      let states: Record<string, boolean> = {};
      try {
        states = idsToCheck.length
          ? await this.profileService.getFollowingStates(idsToCheck)
          : {};
      } catch (statesError) {
        if (requestId !== this.socialRequest) return;
        // Users are already loaded; keep them visible with unknown
        // (false) follow states instead of replacing the list with an error.
        console.warn('No se pudieron consultar los estados de seguimiento de la lista social:', statesError);
        states = {};
      }

      if (requestId !== this.socialRequest) return;

      this.socialFollowStates = { ...states };
    } catch (error) {
      if (requestId !== this.socialRequest) return;

      console.error('Error cargando la lista social:', error);

      this.socialListError =
        error instanceof Error
          ? error.message
          : 'No hemos podido cargar esta lista. Inténtalo de nuevo.';
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }

      if (requestId === this.socialRequest) {
        this.socialListLoading = false;
        this.changeDetector.detectChanges();
      }
    }
  }

  closeSocialList(): void {
    this.socialRequest++;
    this.socialListType = null;
    this.socialUsers = [];
    this.socialSearch = '';
    this.socialFollowStates = {};
    this.socialListError = '';
    this.socialListLoading = false;
  }

  async toggleSocialUserFollow(person: UserProfile): Promise<void> {
    const request = this.loadRequest;
    const socialRequest = this.socialRequest;
    const profileId = this.profile?.id;
    const personId = person.id;
    const isStale = () => request !== this.loadRequest || socialRequest !== this.socialRequest || this.profile?.id !== profileId;
    if (personId === this.currentUserId || this.socialFollowLoadingIds.has(personId)) {
      return;
    }

    const wasFollowing = !!this.socialFollowStates[personId];
    this.socialFollowLoadingIds.add(personId);
    this.socialListError = '';
    this.changeDetector.detectChanges();

    try {
      if (wasFollowing) {
        await this.profileService.unfollowUser(personId);
        if (isStale()) return;
        this.socialFollowStates[personId] = false;
      } else {
        await this.profileService.followUser(personId);
        if (isStale()) return;
        this.socialFollowStates[personId] = true;
      }

      if (this.isOwnProfile) {
        this.followingCount = Math.max(0, this.followingCount + (wasFollowing ? -1 : 1));
      }
    } catch (error) {
      if (isStale()) return;
      console.error('Error al actualizar seguimiento desde la lista:', error);
      this.socialListError = 'No hemos podido actualizar el seguimiento. Inténtalo de nuevo.';
    } finally {
      if (!isStale()) {
        this.socialFollowLoadingIds.delete(personId);
        this.changeDetector.detectChanges();
      }
    }
  }

  openSocialUser(user: UserProfile): void {
    this.closeSocialList();

    void this.router.navigate(['/profile', user.id]);
  }

  // =====================================
  // SEGUIR Y DEJAR DE SEGUIR
  // =====================================

  async toggleFollow(): Promise<void> {
    const request = this.loadRequest;
    const profileId = this.profile?.id;
    const wasFollowing = this.isFollowingUser;
    const isStale = () => request !== this.loadRequest || this.profile?.id !== profileId;
    if (!profileId || this.isOwnProfile || this.followLoading) {
      return;
    }

    this.followLoading = true;
    this.errorMessage = '';

    try {
      if (wasFollowing) {
        await this.profileService.unfollowUser(profileId);
        if (isStale()) return;
        this.isFollowingUser = false;
        this.followersCount = Math.max(0, this.followersCount - 1);
      } else {
        await this.profileService.followUser(profileId);
        if (isStale()) return;
        this.isFollowingUser = true;
        this.followersCount++;
      }
    } catch (error) {
      if (isStale()) return;
      console.error('Error al actualizar seguimiento:', error);
      this.errorMessage = 'No hemos podido actualizar el seguimiento. Inténtalo de nuevo.';
    } finally {
      if (!isStale()) {
        this.followLoading = false;
        this.changeDetector.detectChanges();
      }
    }
  }

  // =====================================
  // FOTOGRAFÍA DE PERFIL
  // =====================================

  async startEditProfile(): Promise<void> {
    if (!this.isOwnProfile || this.loadingEditCategories || this.saving) return;
    this.editSnapshot = {
      username: this.username, displayName: this.displayName, bio: this.bio,
      country: this.country, location: this.location, interestsText: this.interestsText,
      websiteUrl: this.websiteUrl, isPrivate: this.isPrivate,
      selectedCategories: [...this.selectedCategories],
      birthdayDate: this.birthdayDate
    };
    this.selectedFile = null;
    this.selectedCoverFile = null;
    this.coverPositionX = 50;
    this.coverPositionY = 50;
    this.coverZoom = 1;
    this.coverZoomPercent = 100;
    this.clearImagePreviews();
    this.showEditProfile = true;
    this.errorMessage = '';
    this.successMessage = '';
    this.loadingEditCategories = true;
    try {
      const [categories, selected] = await Promise.all([
        this.categoriesService.getActiveCategories(),
        this.preferencesService.getMyPreferences()
      ]);
      this.categories = categories;
      this.selectedCategories = [...selected];
    } catch (error) {
      console.error('Error al cargar los intereses para editar el perfil:', error);
      this.errorMessage = 'No hemos podido cargar tus intereses. Puedes volver a intentarlo.';
    } finally {
      this.loadingEditCategories = false;
      this.changeDetector.detectChanges();
    }
  }

  getCategoryIcon(categoryName: string): string {
    // Mantiene exactamente la misma correspondencia de BangtanIcons que el menú lateral.
    const value = (categoryName ?? '')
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

  toggleInterest(categoryId: number): void {
    this.selectedCategories = this.selectedCategories.includes(categoryId)
      ? this.selectedCategories.filter(id => id !== categoryId)
      : [...this.selectedCategories, categoryId];
    this.errorMessage = '';
  }

  isInterestSelected(categoryId: number): boolean {
    return this.selectedCategories.includes(categoryId);
  }

  cancelEditProfile(): void {
    if (this.saving) return;
    if (this.editSnapshot) Object.assign(this, this.editSnapshot);
    this.selectedCategories = this.editSnapshot?.selectedCategories ? [...this.editSnapshot.selectedCategories] : this.selectedCategories;
    this.selectedFile = null;
    this.selectedCoverFile = null;
    this.clearImagePreviews();
    this.showEditProfile = false;
    this.editSnapshot = null;
    this.errorMessage = '';
  }

  private clearImagePreviews(): void {
    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
    if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl);
    this.previewUrl = '';
    this.coverPreviewUrl = '';
  }

  onCoverSelected(event: Event): void {
    if (!this.isOwnProfile || !this.showEditProfile) return;
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.errorMessage = 'Selecciona una portada JPG, PNG o WEBP.';
      input.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      this.errorMessage = 'La portada no puede superar los 5 MB.';
      input.value = '';
      return;
    }
    if (this.coverPreviewUrl) URL.revokeObjectURL(this.coverPreviewUrl);
    this.selectedCoverFile = file;
    this.coverPreviewUrl = URL.createObjectURL(file);
    this.coverPositionX = 50;
    this.coverPositionY = 50;
    this.coverZoom = 1;
    this.coverZoomPercent = 100;
    this.errorMessage = '';
  }

  onCoverPointerDown(event: PointerEvent): void {
    if (!this.selectedCoverFile || (event.target as HTMLElement).closest('button, label, input')) return;
    const element = event.currentTarget as HTMLElement;
    this.coverDragging = true;
    this.coverDragPointerId = event.pointerId;
    this.coverDragLastX = event.clientX;
    this.coverDragLastY = event.clientY;
    element.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  onCoverPointerMove(event: PointerEvent): void {
    if (!this.coverDragging || this.coverDragPointerId !== event.pointerId) return;
    const element = event.currentTarget as HTMLElement;
    const deltaX = event.clientX - this.coverDragLastX;
    const deltaY = event.clientY - this.coverDragLastY;
    this.coverDragLastX = event.clientX;
    this.coverDragLastY = event.clientY;
    this.coverPositionX = Math.max(0, Math.min(100, this.coverPositionX - (deltaX / Math.max(1, element.clientWidth)) * 100));
    this.coverPositionY = Math.max(0, Math.min(100, this.coverPositionY - (deltaY / Math.max(1, element.clientHeight)) * 100));
  }

  onCoverPointerUp(event: PointerEvent): void {
    if (this.coverDragPointerId !== event.pointerId) return;
    this.coverDragging = false;
    this.coverDragPointerId = null;
  }

  private async createAdjustedCover(file: File): Promise<File> {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    try {
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error('No se pudo leer la imagen de portada.'));
        image.src = objectUrl;
      });

      // Proporción de la portada que se muestra en el perfil.
      const canvas = document.createElement('canvas');
      const width = 1800;
      const height = 320;
      canvas.width = width;
      canvas.height = height;
      const baseScale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const scale = baseScale * this.coverZoom;
      const drawWidth = image.naturalWidth * scale;
      const drawHeight = image.naturalHeight * scale;
      const x = (width - drawWidth) * (this.coverPositionX / 100);
      const y = (height - drawHeight) * (this.coverPositionY / 100);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No se pudo preparar el encuadre de portada.');
      context.drawImage(image, x, y, drawWidth, drawHeight);
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(result => result ? resolve(result) : reject(new Error('No se pudo recortar la portada.')), file.type || 'image/jpeg', 0.92);
      });
      const extension = file.name.includes('.') ? file.name.split('.').pop() : 'jpg';
      return new File([blob], `cover-adjusted.${extension}`, { type: blob.type });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  onAvatarSelected(event: Event): void {
    if (!this.isOwnProfile || !this.showEditProfile || this.saving) return;

    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];

    if (!file) return;

    this.errorMessage = '';
    this.successMessage = '';

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      this.errorMessage = 'Selecciona una imagen JPG, PNG o WEBP.';
      input.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      this.errorMessage = 'La fotografía no puede superar los 2 MB.';
      input.value = '';
      return;
    }

    if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);

    this.selectedFile = file;
    this.previewUrl = URL.createObjectURL(file);
  }

  async uploadAvatar(): Promise<void> {
    if (!this.isOwnProfile || !this.selectedFile) {
      this.errorMessage = 'Primero selecciona una fotografía.';
      return;
    }

    this.uploadingAvatar = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      const publicUrl = await this.avatarService.uploadAvatar(this.selectedFile);

      await this.profileService.updateAvatarUrl(publicUrl);

      this.avatarUrl = publicUrl;
      this.selectedFile = null;

      if (this.previewUrl) {
        URL.revokeObjectURL(this.previewUrl);
        this.previewUrl = '';
      }

      this.successMessage = '¡Tu fotografía de perfil se ha actualizado!';
    } catch (error) {
      console.error('Error al subir la fotografía:', error);
      this.errorMessage = 'No hemos podido subir tu fotografía. Inténtalo de nuevo.';
    } finally {
      this.uploadingAvatar = false;
      this.changeDetector.detectChanges();
    }
  }

  // =====================================
  // ACTIVIDAD DEL PERFIL
  // =====================================

  async loadProfileActivity(request = this.loadRequest): Promise<void> {
    const profileId = this.profile?.id;
    if (!profileId) return;
    this.reviewsLoading = true;
    this.reviewsError = '';
    this.activity = [];
    this.changeDetector.markForCheck();

    const reports: string[] = [];
    try {
      const results = await Promise.allSettled([
        this.reviewsService.getReviewsForUser(profileId),
        this.loadProfilePosts(profileId),
        this.loadProfileLists(profileId),
        this.isOwnProfile ? this.loadProfileFavorites(profileId) : Promise.resolve([])
      ]);
      if (request !== this.loadRequest) return;

      const [reviewsResult, postsResult, listsResult, favoritesResult] = results;
      const reviews = reviewsResult.status === 'fulfilled' ? reviewsResult.value : [];
      const posts = postsResult.status === 'fulfilled' ? postsResult.value : [];
      const lists = listsResult.status === 'fulfilled' ? listsResult.value : [];
      const favorites = favoritesResult.status === 'fulfilled' ? favoritesResult.value : [];
      if (reviewsResult.status === 'rejected') reports.push('reseñas');
      if (postsResult.status === 'rejected') reports.push('publicaciones');
      if (listsResult.status === 'rejected') reports.push('listas');
      if (favoritesResult.status === 'rejected') reports.push('favoritos');

      const uniqueReviews = new Map<string, ContentReview>();
      for (const review of reviews) {
        const key = `${review.user_id}|${review.content_source}|${review.content_type}|${review.content_id}`;
        const current = uniqueReviews.get(key);
        const reviewDate = new Date(review.updated_at || review.created_at).getTime();
        const currentDate = current ? new Date(current.updated_at || current.created_at).getTime() : -Infinity;
        if (!current || reviewDate > currentDate) uniqueReviews.set(key, review);
      }
      this.myReviews = [...uniqueReviews.values()].map(review => ({
        ...review,
        displayTitle: this.contentTypeLabel(review.content_type),
        displayImage: null
      }));

      this.activity = [
        ...posts.map(post => ({
          id: `post-${post.id}`, kind: 'post' as const, created_at: post.created_at,
          content: post.content, image_url: post.image_url,
          likeCount: post.likeCount, commentCount: post.commentCount
        })),
        ...this.myReviews.map(review => ({
          id: `review-${review.id}`, kind: 'review' as const,
          created_at: review.updated_at || review.created_at, review
        })),
        ...lists.map(list => ({
          id: `list-${list.id}`, kind: 'list' as const, created_at: list.created_at,
          listName: list.name, description: list.description
        })),
        ...favorites.map(favorite => ({
          id: `favorite-${favorite.id}`, kind: 'favorite' as const, created_at: favorite.created_at,
          favoriteTitle: favorite.displayTitle, favoriteImage: favorite.displayImage
        }))
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
      this.reviewsError = reports.length
        ? `No se pudieron cargar ${reports.join(', ')}. El resto de la actividad sigue disponible.`
        : '';
      this.changeDetector.markForCheck();

      // No bloquees el perfil ni el primer render mientras se resuelven datos externos.
      void this.enrichActivityContent(request, this.myReviews, favorites);
    } finally {
      if (request === this.loadRequest) {
        this.reviewsLoading = false;
        this.changeDetector.markForCheck();
      }
    }
  }

  private async loadProfilePosts(profileId: string): Promise<Array<{
    id: string; content: string | null; image_url: string | null; created_at: string;
    likeCount?: number; commentCount?: number;
  }>> {
    let query = this.supabase.client.from('posts')
      .select('id,content,image_url,created_at,is_public')
      .eq('user_id', profileId);
    if (!this.isOwnProfile) query = query.eq('is_public', true);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    const rows = data ?? [];
    const ids = rows.map(row => row.id);
    if (!ids.length) return [];
    const [likes, comments] = await Promise.all([
      this.supabase.client.from('post_likes').select('post_id').in('post_id', ids),
      this.supabase.client.from('post_comments').select('post_id').in('post_id', ids)
    ]);
    if (likes.error) console.warn('No se pudieron consultar los me gusta de las publicaciones:', likes.error);
    if (comments.error) console.warn('No se pudieron consultar los comentarios de las publicaciones:', comments.error);
    const likeCounts = new Map<string, number>();
    const commentCounts = new Map<string, number>();
    if (!likes.error) {
      for (const row of likes.data ?? []) likeCounts.set(row.post_id, (likeCounts.get(row.post_id) ?? 0) + 1);
    }
    if (!comments.error) {
      for (const row of comments.data ?? []) commentCounts.set(row.post_id, (commentCounts.get(row.post_id) ?? 0) + 1);
    }
    return rows.map(row => ({
      id: row.id, content: row.content, image_url: row.image_url, created_at: row.created_at,
      likeCount: likes.error ? undefined : likeCounts.get(row.id) ?? 0,
      commentCount: comments.error ? undefined : commentCounts.get(row.id) ?? 0
    }));
  }

  private async loadProfileLists(profileId: string): Promise<Array<{
    id: string; name: string; description: string | null; created_at: string;
  }>> {
    let query = this.supabase.client.from('user_lists')
      .select('id,name,description,created_at,is_public')
      .eq('user_id', profileId);
    if (!this.isOwnProfile) query = query.eq('is_public', true);
    const { data, error } = await query.order('created_at', { ascending: false });
    if (error) throw error;
    return data ?? [];
  }

  private async loadProfileFavorites(profileId: string): Promise<Array<{
    id: string; content_source: string; content_type: string; content_id: string; created_at: string;
    displayTitle: string; displayImage: string | null;
  }>> {
    const { data, error } = await this.supabase.client.from('content_favorites')
      .select('id,content_source,content_type,content_id,created_at')
      .eq('user_id', profileId).order('created_at', { ascending: false });
    if (error) throw error;
    const seenFavorites = new Set<string>();
    return (data ?? []).filter(favorite => {
      const key = `${favorite.content_source}|${favorite.content_type}|${favorite.content_id}`;
      if (seenFavorites.has(key)) return false;
      seenFavorites.add(key);
      return true;
    }).map(favorite => ({
      ...favorite,
      displayTitle: this.contentTypeLabel(favorite.content_type),
      displayImage: null
    }));
  }

  private contentTypeLabel(contentType: string): string {
    return contentType === 'tv' ? 'Serie'
      : contentType === 'movie' ? 'Película' : contentType;
  }

  private async enrichActivityContent(
    request: number,
    reviews: Array<ContentReview & { displayTitle: string; displayImage: string | null }>,
    favorites: Array<{
      id: string; content_source: string; content_type: string; content_id: string; created_at: string;
      displayTitle: string; displayImage: string | null;
    }>
  ): Promise<void> {
    const references = new Map<string, { source: string; type: string; id: string }>();
    for (const entry of [...reviews, ...favorites]) {
      const key = `${entry.content_source}|${entry.content_type}|${entry.content_id}`;
      references.set(key, { source: entry.content_source, type: entry.content_type, id: entry.content_id });
    }

    const displays = new Map<string, ActivityContentDisplay>();
    await Promise.all([...references].map(async ([key, reference]) => {
      let display: ActivityContentDisplay = {
        displayTitle: this.contentTypeLabel(reference.type),
        displayImage: null
      };
      try {
        if (reference.source === 'tmdb') {
          const type: 'movie' | 'tv' = reference.type === 'tv' ? 'tv' : 'movie';
          const content = await this.tmdb.getDetails(Number(reference.id), type);
          display = {
            displayTitle: content.title || content.name || display.displayTitle,
            displayImage: content.backdrop_path || content.poster_path
              ? `https://image.tmdb.org/t/p/w780${content.backdrop_path || content.poster_path}`
              : null
          };
        } else if (reference.source === 'community') {
          const content = await this.communityCatalog.getById(reference.id);
          display = {
            displayTitle: content?.title || display.displayTitle,
          displayImage: content?.poster_url ?? null
          };
        }
      } catch { /* La actividad ya se muestra con título de categoría. */ }
      displays.set(key, display);
    }));

    if (request !== this.loadRequest) return;
    const applyDisplay = <T extends { content_source: string; content_type: string; content_id: string }>(
      item: T
    ): T & ActivityContentDisplay => ({
      ...item,
      ...(displays.get(`${item.content_source}|${item.content_type}|${item.content_id}`)
        ?? { displayTitle: this.contentTypeLabel(item.content_type), displayImage: null })
    });
    this.myReviews = this.myReviews.map(review => applyDisplay(review));
    this.activity = this.activity.map(entry => {
      if (entry.kind === 'review' && entry.review) {
        return { ...entry, review: applyDisplay(entry.review) };
      }
      if (entry.kind === 'favorite') {
        const favorite = favorites.find(item => `favorite-${item.id}` === entry.id);
        if (favorite) {
          const display = displays.get(`${favorite.content_source}|${favorite.content_type}|${favorite.content_id}`);
          return {
            ...entry,
            favoriteTitle: display?.displayTitle ?? entry.favoriteTitle,
            favoriteImage: display?.displayImage ?? null
          };
        }
      }
      return entry;
    });
    this.changeDetector.markForCheck();
  }

  openReviewedContent(review: ContentReview): void {
    const breadcrumbParent = {
      label: this.displayName || 'Perfil',
      url: this.isOwnProfile ? '/profile' : `/profile/${this.profile?.id ?? ''}`,
    };
    if (review.content_source === 'tmdb') {
      void this.router.navigate(['/contenido', review.content_type, review.content_id], { state: { breadcrumbParent } });
      return;
    }

    void this.router.navigate(['/ficha-comunidad', review.content_id], { state: { breadcrumbParent } });
  }

  // =====================================
  // GUARDAR PERFIL
  // =====================================

  async saveProfile(): Promise<void> {
    if (!this.isOwnProfile || !this.showEditProfile || this.saving) return;

    const normalizedUsername = this.username.trim();
    const normalizedDisplayName = this.displayName.trim();
    const normalizedBio = this.bio.trim();
    const normalizedCategories = [...new Set(this.selectedCategories)];
    const normalizedInterests = this.categories
      .filter(category => normalizedCategories.includes(category.id))
      .map(category => category.name);

    if (!normalizedUsername) {
      this.errorMessage = 'El nombre de usuario es obligatorio.';
      return;
    }

    if (!normalizedDisplayName) {
      this.errorMessage = 'El nombre visible es obligatorio.';
      return;
    }

    if (this.websiteUrl.trim() && !/^https?:\/\//i.test(this.websiteUrl.trim())) {
      this.errorMessage = 'La página web debe comenzar por https:// o http://.';
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.successMessage = '';

    try {
      // Primero subimos los archivos seleccionados. Las rutas de avatar y portada
      // son independientes dentro del bucket, por lo que no se sobrescriben.
      let nextAvatarUrl = this.avatarUrl || null;
      let nextCoverUrl = this.coverUrl || null;

      if (this.selectedFile) {
        this.uploadingAvatar = true;
        nextAvatarUrl = await this.avatarService.uploadAvatar(this.selectedFile);
      }

      if (this.selectedCoverFile) {
        this.uploadingCover = true;
        const adjustedCover = await this.createAdjustedCover(this.selectedCoverFile);
        nextCoverUrl = await this.avatarService.uploadCover(adjustedCover);
      }

      // Las preferencias usan la misma tabla/servicio que el onboarding.
      await this.preferencesService.saveMyPreferences(normalizedCategories);

      // Guardamos los datos visibles del perfil y sus etiquetas de intereses.
      await this.profileService.updateMyProfile({
        username: normalizedUsername,
        display_name: normalizedDisplayName,
        bio: normalizedBio || null,
        avatar_url: nextAvatarUrl,
        cover_url: nextCoverUrl,
        country: this.country.trim() || null,
        location: this.location.trim() || null,
        interests: normalizedInterests,
        website_url: this.websiteUrl.trim() || null,
        is_private: this.isPrivate,
        birthday_date: this.birthdayDate || null
      });

      this.selectedCategories = normalizedCategories;
      this.interestsText = normalizedInterests.join(', ');
      this.avatarUrl = nextAvatarUrl ?? '';
      this.coverUrl = nextCoverUrl ?? '';

      if (this.profile) {
        this.profile = {
          ...this.profile,
          username: normalizedUsername,
          display_name: normalizedDisplayName,
          bio: normalizedBio || null,
          avatar_url: nextAvatarUrl,
          cover_url: nextCoverUrl,
          country: this.country.trim() || null,
          location: this.location.trim() || null,
          interests: normalizedInterests,
          website_url: this.websiteUrl.trim() || null,
          is_private: this.isPrivate,
        birthday_date: this.birthdayDate || null
        };
      }

      this.selectedFile = null;
      this.selectedCoverFile = null;
      this.clearImagePreviews();
      this.showEditProfile = false;
      this.editSnapshot = null;
      this.successMessage = '¡Tu perfil se ha actualizado correctamente!';
    } catch (error) {
      console.error('Error al guardar el perfil:', error);
      this.errorMessage = 'No hemos podido guardar todos los cambios. Comprueba la conexión y los permisos de Storage e inténtalo de nuevo.';
    } finally {
      this.saving = false;
      this.uploadingAvatar = false;
      this.uploadingCover = false;
      this.changeDetector.detectChanges();
    }
  }

  goHome(): void {
    void this.router.navigate([this.isOwnProfile ? '/home' : '/explorar']);
  }
}
