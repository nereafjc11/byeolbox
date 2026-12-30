import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SupabaseService } from '../../services/supabase.service';
import { ClubsService, Club } from '../../services/clubs.service';
import { IdentityHeader } from '../../layout/identity-header/identity-header';
import { BreadcrumbsService } from '../../layout/breadcrumbs/breadcrumbs.service';

interface ClubPost {
  id: string;
  club_id: string;
  user_id: string;
  content: string | null;
  image_url: string | null;
  created_at: string;
  author_name: string;
  author_avatar: string | null;
}

@Component({
  selector: 'app-comunidad-detalle',
  standalone: true,
  imports: [CommonModule, FormsModule, IdentityHeader],
  templateUrl: './comunidad-detalle.html',
  styleUrl: './comunidad-detalle.css'
})
export class ComunidadDetalle implements OnInit, OnDestroy {
  club: Club | null = null;
  posts: ClubPost[] = [];
  userId: string | null = null;
  loading = true;
  error = '';
  content = '';
  selectedImage: File | null = null;
  imagePreview = '';
  publishing = false;
  isMember = false;
  canView = false;
  isOwner = false;
  showEditClub = false;
  savingClub = false;
  editName = '';
  editDescription = '';
  editVisibility: 'public' | 'private' = 'public';
  editJoinMode: 'open' | 'approval' = 'open';
  editCategoryId: number | null = null;
  categories: Array<{ id: number; name: string }> = [];
  selectedCover: File | null = null;
  selectedAvatar: File | null = null;
  coverEditPreview = '';
  avatarEditPreview = '';

  constructor(
    private route: ActivatedRoute,
    private supabase: SupabaseService,
    private clubsService: ClubsService,
    private cdr: ChangeDetectorRef,
    private breadcrumbs: BreadcrumbsService,
    private router: Router,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  ngOnDestroy(): void {
    this.clearImagePreview();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    this.breadcrumbs.setContext({
      routePath: this.router.url.split('?')[0],
      parents: [{ label: 'Explorar', url: '/explorar' }],
      currentLabel: 'Comunidad',
    });
    try {
      const id = this.route.snapshot.paramMap.get('id');
      if (!id) throw new Error('No se ha encontrado esta comunidad.');

      const { data } = await this.supabase.client.auth.getUser();
      this.userId = data.user?.id ?? null;
      this.club = await this.clubsService.getClubById(id);
      this.breadcrumbs.setContext({
        routePath: this.router.url.split('?')[0],
        parents: [{ label: 'Explorar', url: '/explorar' }],
        currentLabel: this.club.name,
      });
      this.isOwner = this.club.created_by === this.userId;
      this.editName = this.club.name;
      this.editDescription = this.club.description ?? '';
      this.editVisibility = this.club.visibility;
      this.editJoinMode = this.club.join_mode;
      this.editCategoryId = this.club.category_id;
      const { data: categories, error: categoriesError } = await this.supabase.client.from('categories').select('id, name').eq('is_active', true).order('sort_order');
      if (categoriesError) throw categoriesError;
      this.categories = (categories ?? []) as Array<{ id: number; name: string }>;

      if (this.userId) {
        const { data: membership, error: membershipError } = await this.supabase.client
          .from('club_members')
          .select('club_id')
          .eq('club_id', id)
          .eq('user_id', this.userId)
          .maybeSingle();
        if (membershipError) throw membershipError;
        this.isMember = !!membership;
      }

      this.canView = this.club.visibility === 'public' || this.isMember || this.club.created_by === this.userId;
      if (!this.canView) throw new Error('Esta comunidad es privada. Necesitas una invitación para acceder.');
      this.posts = await this.clubsService.getClubPosts(id) as ClubPost[];
    } catch (e: any) {
      console.error('Error abriendo comunidad:', e);
      this.error = e?.message || 'No se ha podido abrir la comunidad.';
    } finally {
      this.loading = false;
      this.cdr.markForCheck();
    }
  }

  openEditClub(): void {
    if (!this.isOwner || !this.club) return;
    this.editName = this.club.name; this.editDescription = this.club.description ?? '';
    this.editVisibility = this.club.visibility; this.editJoinMode = this.club.join_mode;
    this.editCategoryId = this.club.category_id; this.showEditClub = true; this.error = '';
  }

  closeEditClub(): void {
    if (this.savingClub) return;
    this.showEditClub = false; this.selectedCover = null; this.selectedAvatar = null; this.clearEditPreviews();
  }

  onClubImageSelected(event: Event, kind: 'cover' | 'avatar'): void {
    const input = event.target as HTMLInputElement; const file = input.files?.[0] ?? null;
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error = 'Selecciona una imagen JPG, PNG o WEBP de hasta 5 MB.'; input.value = ''; return;
    }
    if (kind === 'cover') { this.selectedCover = file; if (this.coverEditPreview) URL.revokeObjectURL(this.coverEditPreview); this.coverEditPreview = URL.createObjectURL(file); }
    else { this.selectedAvatar = file; if (this.avatarEditPreview) URL.revokeObjectURL(this.avatarEditPreview); this.avatarEditPreview = URL.createObjectURL(file); }
    this.error = '';
  }

  private clearEditPreviews(): void {
    if (this.coverEditPreview) URL.revokeObjectURL(this.coverEditPreview);
    if (this.avatarEditPreview) URL.revokeObjectURL(this.avatarEditPreview);
    this.coverEditPreview = ''; this.avatarEditPreview = '';
  }

  async saveClubChanges(): Promise<void> {
    if (!this.club || !this.isOwner || this.savingClub) return;
    const name = this.editName.trim();
    if (name.length < 3 || name.length > 60) { this.error = 'El nombre debe tener entre 3 y 60 caracteres.'; return; }
    this.savingClub = true; this.error = '';
    try {
      let coverUrl = this.club.cover_url; let avatarUrl = this.club.avatar_url;
      if (this.selectedCover) coverUrl = await this.clubsService.uploadClubImage(this.selectedCover, this.club.id, 'cover');
      if (this.selectedAvatar) avatarUrl = await this.clubsService.uploadClubImage(this.selectedAvatar, this.club.id, 'avatar');
      let categoryName: string | null = null;
      if (this.editCategoryId !== null) {
        const { data: category, error: categoryError } = await this.supabase.client.from('categories').select('name').eq('id', this.editCategoryId).maybeSingle();
        if (categoryError) throw categoryError; categoryName = category?.name ?? null;
      }
      const nextJoinMode = this.editVisibility === 'private' ? 'approval' : this.editJoinMode;
      const { error } = await this.supabase.client.from('clubs').update({
        name, description: this.editDescription.trim() || null, category_id: this.editCategoryId,
        visibility: this.editVisibility, join_mode: nextJoinMode, cover_url: coverUrl, avatar_url: avatarUrl,
        updated_at: new Date().toISOString()
      }).eq('id', this.club.id);
      if (error) throw error;
      this.club = { ...this.club, name, description: this.editDescription.trim() || null,
        category_id: this.editCategoryId, category_name: categoryName, visibility: this.editVisibility,
        join_mode: nextJoinMode, cover_url: coverUrl, avatar_url: avatarUrl };
      this.selectedCover = null; this.selectedAvatar = null; this.clearEditPreviews(); this.showEditClub = false;
    } catch (e: any) {
      console.error('Error guardando la comunidad:', e); this.error = e?.message || 'No se han podido guardar los cambios.';
    } finally { this.savingClub = false; this.cdr.markForCheck(); }
  }

  onImageSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (!file) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      this.error = 'Selecciona una imagen JPG, PNG o WEBP de hasta 5 MB.';
      input.value = '';
      return;
    }

    this.clearImagePreview();
    this.selectedImage = file;
    this.imagePreview = URL.createObjectURL(file);
    this.error = '';
    this.cdr.markForCheck();
  }

  removeSelectedImage(): void {
    this.selectedImage = null;
    this.clearImagePreview();
  }

  private clearImagePreview(): void {
    if (this.imagePreview) URL.revokeObjectURL(this.imagePreview);
    this.imagePreview = '';
  }

  async publish(): Promise<void> {
    if (!this.club || !this.userId || !this.isMember || this.publishing) return;
    if (!this.content.trim() && !this.selectedImage) return;

    this.publishing = true;
    this.error = '';
    try {
      let imageUrl: string | null = null;
      if (this.selectedImage) {
        imageUrl = await this.clubsService.uploadClubImage(this.selectedImage, this.club.id, 'post');
      }

      await this.clubsService.createClubPost(this.club.id, this.content.trim(), imageUrl);
      this.content = '';
      this.selectedImage = null;
      this.clearImagePreview();
      this.posts = await this.clubsService.getClubPosts(this.club.id) as ClubPost[];
    } catch (e: any) {
      console.error('Error publicando:', e);
      this.error = e?.message || 'No se ha podido publicar.';
    } finally {
      this.publishing = false;
      this.cdr.markForCheck();
    }
  }

  formatDate(value: string): string {
    return new Date(value).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
  }
}
