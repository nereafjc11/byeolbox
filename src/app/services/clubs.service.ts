import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type ClubVisibility = 'public' | 'private';
export type ClubJoinMode = 'open' | 'approval';

export interface Club {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  cover_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  join_mode: ClubJoinMode;
  visibility: ClubVisibility;
  category_id: number | null;
  category_name?: string | null;
  owner_name?: string | null;
  owner_username?: string | null;
  member_count?: number;
  is_member?: boolean;
  has_pending_request?: boolean;
}

export interface CreateClubInput {
  name: string;
  description: string | null;
  category_id: number | null;
  visibility: ClubVisibility;
  join_mode: ClubJoinMode;
  cover_url?: string | null;
  avatar_url?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ClubsService {
  constructor(private supabaseService: SupabaseService) {}

  private get client() {
    return this.supabaseService.client;
  }

  async getPublicClubs(currentUserId: string | null): Promise<Club[]> {
    const { data: clubs, error } = await this.client
      .from('clubs')
      .select(
        'id, name, description, avatar_url, cover_url, created_by, created_at, updated_at, join_mode, visibility, category_id',
      )
      .eq('visibility', 'public')
      .order('created_at', { ascending: false })
      .limit(40);

    if (error) throw error;
    const rows = (clubs ?? []) as Club[];
    if (!rows.length) return [];

    const clubIds = rows.map((club) => club.id);
    const ownerIds = [...new Set(rows.map((club) => club.created_by))];
    const categoryIds = [
      ...new Set(rows.map((club) => club.category_id).filter((id): id is number => id !== null)),
    ];

    const [membersResult, profilesResult, categoriesResult, myMembershipsResult, requestsResult] =
      await Promise.all([
        this.client.from('club_members').select('club_id').in('club_id', clubIds),
        this.client.from('profiles').select('id, display_name, username').in('id', ownerIds),
        categoryIds.length
          ? this.client.from('categories').select('id, name').in('id', categoryIds)
          : Promise.resolve({ data: [], error: null } as any),
        currentUserId
          ? this.client
              .from('club_members')
              .select('club_id')
              .eq('user_id', currentUserId)
              .in('club_id', clubIds)
          : Promise.resolve({ data: [], error: null } as any),
        currentUserId
          ? this.client
              .from('join_requests')
              .select('club_id')
              .eq('user_id', currentUserId)
              .eq('status', 'pending')
              .in('club_id', clubIds)
          : Promise.resolve({ data: [], error: null } as any),
      ]);

    if (membersResult.error) throw membersResult.error;
    if (profilesResult.error) throw profilesResult.error;
    if (categoriesResult.error) throw categoriesResult.error;
    if (myMembershipsResult.error) throw myMembershipsResult.error;
    if (requestsResult.error) throw requestsResult.error;

    const memberCounts = new Map<string, number>();
    for (const row of membersResult.data ?? []) {
      memberCounts.set(row.club_id, (memberCounts.get(row.club_id) ?? 0) + 1);
    }

    const profiles = new Map(
      (profilesResult.data ?? []).map((profile: any) => [profile.id, profile]),
    );
    const categories = new Map<number, string>(
      (categoriesResult.data ?? []).map(
        (category: any) => [Number(category.id), String(category.name)] as [number, string],
      ),
    );
    const myClubIds = new Set((myMembershipsResult.data ?? []).map((row: any) => row.club_id));
    const pendingClubIds = new Set((requestsResult.data ?? []).map((row: any) => row.club_id));

    return rows.map((club) => {
      const owner: any = profiles.get(club.created_by);
      return {
        ...club,
        owner_name: owner?.display_name || owner?.username || 'Miembro de Byeolbox',
        owner_username: owner?.username || null,
        category_name:
          club.category_id === null ? null : (categories.get(club.category_id) ?? null),
        member_count: memberCounts.get(club.id) ?? 0,
        is_member: myClubIds.has(club.id),
        has_pending_request: pendingClubIds.has(club.id),
      };
    });
  }

  async createClub(input: CreateClubInput): Promise<Club> {
    const { data: authData, error: authError } = await this.client.auth.getUser();
    if (authError || !authData.user)
      throw new Error('Debes iniciar sesión para crear una comunidad.');

    const name = input.name.trim();
    if (name.length < 3 || name.length > 60) {
      throw new Error('El nombre debe tener entre 3 y 60 caracteres.');
    }

    const { data, error } = await this.client
      .from('clubs')
      .insert({
        name,
        description: input.description?.trim() || null,
        category_id: input.category_id,
        visibility: input.visibility,
        join_mode: input.visibility === 'private' ? 'approval' : input.join_mode,
        cover_url: input.cover_url ?? null,
        avatar_url: input.avatar_url ?? null,
        created_by: authData.user.id,
      })
      .select(
        'id, name, description, avatar_url, cover_url, created_by, created_at, updated_at, join_mode, visibility, category_id',
      )
      .single();

    if (error) throw error;
    return data as Club;
  }


  async uploadClubImage(file: File, clubId: string, kind: 'cover' | 'avatar' | 'post'): Promise<string> {
    if (!file.type.startsWith('image/')) throw new Error('El archivo debe ser una imagen.');
    if (file.size > 5 * 1024 * 1024) throw new Error('La imagen no puede superar los 5 MB.');

    const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
    const path = `${clubId}/${kind}-${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const { error } = await this.client.storage.from('club-media').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    });
    if (error) throw error;

    const { data } = this.client.storage.from('club-media').getPublicUrl(path);
    return data.publicUrl;
  }

  async updateClubImages(clubId: string, values: { cover_url?: string | null; avatar_url?: string | null }): Promise<void> {
    const { error } = await this.client.from('clubs').update(values).eq('id', clubId);
    if (error) throw error;
  }

  async getClubById(clubId: string): Promise<Club> {
    const { data, error } = await this.client
      .from('clubs')
      .select('id, name, description, avatar_url, cover_url, created_by, created_at, updated_at, join_mode, visibility, category_id')
      .eq('id', clubId)
      .single();
    if (error) throw error;

    const club = data as Club;
    const [{ data: owner, error: ownerError }, { data: category, error: categoryError }, { count, error: countError }] =
      await Promise.all([
        this.client.from('profiles').select('display_name, username').eq('id', club.created_by).maybeSingle(),
        club.category_id
          ? this.client.from('categories').select('name').eq('id', club.category_id).maybeSingle()
          : Promise.resolve({ data: null, error: null } as any),
        this.client.from('club_members').select('*', { count: 'exact', head: true }).eq('club_id', clubId),
      ]);
    if (ownerError) throw ownerError;
    if (categoryError) throw categoryError;
    if (countError) throw countError;

    return {
      ...club,
      owner_name: owner?.display_name || owner?.username || 'Miembro de Byeolbox',
      owner_username: owner?.username ?? null,
      category_name: category?.name ?? null,
      member_count: count ?? 0,
    };
  }

  async getClubPosts(clubId: string): Promise<any[]> {
    const { data, error } = await this.client
      .from('club_posts')
      .select('id, club_id, user_id, content, image_url, created_at, updated_at')
      .eq('club_id', clubId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw error;

    const posts = data ?? [];
    const userIds = [...new Set(posts.map((post: any) => post.user_id))];
    if (!userIds.length) return posts.map((post: any) => ({ ...post, author_name: 'Miembro', author_avatar: null }));

    const { data: profiles, error: profilesError } = await this.client
      .from('profiles')
      .select('id, display_name, username, avatar_url')
      .in('id', userIds);
    if (profilesError) throw profilesError;

    const byId = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
    return posts.map((post: any) => {
      const author: any = byId.get(post.user_id);
      return {
        ...post,
        author_name: author?.display_name || author?.username || 'Miembro',
        author_avatar: author?.avatar_url ?? null,
      };
    });
  }

  async createClubPost(clubId: string, content: string, imageUrl: string | null = null): Promise<void> {
    const { data: authData, error: authError } = await this.client.auth.getUser();
    if (authError || !authData.user) throw new Error('Inicia sesión para publicar.');
    if (!content.trim() && !imageUrl) throw new Error('Escribe algo o añade una imagen.');

    const { error } = await this.client.from('club_posts').insert({
      club_id: clubId,
      user_id: authData.user.id,
      content: content.trim() || null,
      image_url: imageUrl,
    });
    if (error) throw error;
  }

  async joinOpenClub(clubId: string): Promise<void> {
    const { data: authData, error: authError } = await this.client.auth.getUser();
    if (authError || !authData.user) throw new Error('Inicia sesión para unirte a una comunidad.');

    const { error } = await this.client.from('club_members').insert({
      club_id: clubId,
      user_id: authData.user.id,
      role: 'member',
    });

    if (error) {
      if (error.code === '23505') throw new Error('Ya formas parte de esta comunidad.');
      throw error;
    }
  }

  async requestToJoin(clubId: string): Promise<void> {
    const { data: authData, error: authError } = await this.client.auth.getUser();
    if (authError || !authData.user) throw new Error('Inicia sesión para solicitar acceso.');

    const { error } = await this.client.from('join_requests').insert({
      club_id: clubId,
      user_id: authData.user.id,
      status: 'pending',
    });

    if (error) {
      if (error.code === '23505')
        throw new Error('Ya tienes una solicitud pendiente para esta comunidad.');
      throw error;
    }
  }
}
