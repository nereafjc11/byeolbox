
import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CommunityCategory } from '../models/community-catalog.model';

export interface CommunityCatalogItem {
  id: string;
  created_by: string | null;
  category_slug: string;
  content_type: CommunityCategory | string;
  title: string;
  original_title: string | null;
  release_year: number | null;
  overview: string | null;
  poster_url: string | null;
  country: string | null;
  genres: string[];
  tmdb_id: number | null;
  details: Record<string, string | number | null>;
  created_at: string;
  updated_at?: string | null;
}

export interface CreateCommunityItemInput {
  category: CommunityCategory;
  title: string;
  original_title?: string | null;
  release_year?: number | null;
  overview?: string | null;
  country?: string | null;
  genres?: string[];
  tmdb_id?: number | null;
  poster?: File | null;
  details?: Record<string, string | number | null>;
  category_slug?: string;
  content_type?: string;
  removePoster?: boolean;
}

@Injectable({ providedIn: 'root' })
export class CommunityCatalogService {
  private readonly table = 'community_catalog_items';
  private readonly bucket = 'community-posters';
  private static readonly TTL_MS = 60_000;
  private readonly listCache = new Map<string, { expiresAt: number; data: CommunityCatalogItem[] }>();
  private readonly listInFlight = new Map<string, Promise<CommunityCatalogItem[]>>();
  private readonly byIdCache = new Map<string, { expiresAt: number; data: CommunityCatalogItem | null }>();
  private readonly byIdInFlight = new Map<string, Promise<CommunityCatalogItem | null>>();
  private cacheGeneration = 0;

  private invalidateCaches(): void {
    this.cacheGeneration++;
    this.listCache.clear();
    this.byIdCache.clear();
    this.listInFlight.clear();
    this.byIdInFlight.clear();
  }

  constructor(private supabase: SupabaseService) {}

  private categorySlug(category: CommunityCategory): string {
    const slugs: Record<CommunityCategory, string> = {
      movie: 'peliculas-series',
      tv: 'peliculas-series',
      book: 'libros',
      music: 'musica',
      skincare: 'skincare',
      fashion: 'moda-estilo',
      travel: 'viajes',
      other: 'otros',
    };

    return slugs[category];
  }

  async findMatches(
    title: string,
    category: CommunityCategory
  ): Promise<CommunityCatalogItem[]> {
    const clean = title.trim();
    if (!clean) return [];

    const { data, error } = await this.supabase.client
      .from(this.table)
      .select('*')
      .eq('category_slug', this.categorySlug(category))
      .eq('content_type', category)
      .ilike('title', `%${this.escapeLike(clean)}%`)
      .order('created_at', { ascending: false })
      .limit(12);

    if (error) throw error;
    return (data ?? []) as CommunityCatalogItem[];
  }

  // Busca una ficha por su identificador único de TMDB.
  async findByTmdbId(
    tmdbId: number,
    category: CommunityCategory
  ): Promise<CommunityCatalogItem | null> {
    if (!tmdbId) return null;

    const { data, error } = await this.supabase.client
      .from(this.table)
      .select('*')
      .eq('content_type', category)
      .eq('tmdb_id', tmdbId)
      .maybeSingle();

    if (error) throw error;
    return data as CommunityCatalogItem | null;
  }

  // Comprueba coincidencia exacta de título y año.
  async findExactTitle(
    title: string,
    year: number | null,
    category: CommunityCategory
  ): Promise<CommunityCatalogItem | null> {
    const clean = title.trim();
    if (!clean) return null;

    const { data, error } = await this.supabase.client
      .from(this.table)
      .select('*')
      .eq('category_slug', this.categorySlug(category))
      .eq('content_type', category)
      // Escapar comodines para que % y _ se busquen como caracteres literales.
      .ilike('title', this.escapeLike(clean))
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) throw error;

    const normalized = this.normalize(clean);

    return (
      (data ?? []).find((item: CommunityCatalogItem) =>
        this.normalize(item.title) === normalized &&
        (item.release_year ?? 0) === (year ?? 0)
      ) ?? null
    );
  }

  async list(category: CommunityCategory): Promise<CommunityCatalogItem[]> {
    const key = category;
    const cached = this.listCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    const inFlight = this.listInFlight.get(key);
    if (inFlight) return inFlight;

    const generation = this.cacheGeneration;
    let promise!: Promise<CommunityCatalogItem[]>;
    promise = (async () => {
      try {
        const { data, error } = await this.supabase.client
          .from(this.table)
          .select('*')
          .eq('category_slug', this.categorySlug(category))
          .eq('content_type', category)
          .order('created_at', { ascending: false })
          .limit(60);

        if (error) throw error;
        const result = (data ?? []) as CommunityCatalogItem[];
        if (generation === this.cacheGeneration) {
          this.listCache.set(key, { expiresAt: Date.now() + CommunityCatalogService.TTL_MS, data: result });
        }
        return result;
      } finally {
        if (this.listInFlight.get(key) === promise) this.listInFlight.delete(key);
      }
    })();
    this.listInFlight.set(key, promise);
    return promise;
  }

  async search(query: string): Promise<CommunityCatalogItem[]> {
    const normalizedQuery = this.normalize(query);
    if (!normalizedQuery) return [];

    const categories: CommunityCategory[] = [
      'movie', 'tv', 'music', 'book', 'skincare', 'fashion', 'travel', 'other',
    ];
    const results = await Promise.allSettled(categories.map(category => this.list(category)));
    const available = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
    if (!available.length && results.every(result => result.status === 'rejected')) {
      throw new Error('No se pudieron consultar los catálogos de la comunidad.');
    }

    const matches = available.filter(item => {
      const detailsText = Object.values(item.details ?? {}).flatMap(value =>
        Array.isArray(value) ? value : [value]
      ).filter(value => value !== null && value !== undefined).join(' ');
      const searchableText = [
        item.title,
        item.original_title ?? '',
        item.overview ?? '',
        item.country ?? '',
        item.content_type,
        item.category_slug,
        ...(item.genres ?? []),
        detailsText,
      ].join(' ');
      return this.normalize(searchableText).includes(normalizedQuery);
    });

    return matches.sort((a, b) => {
      const titleA = this.normalize(a.title);
      const titleB = this.normalize(b.title);
      const score = (title: string): number => title === normalizedQuery ? 0 : title.startsWith(normalizedQuery) ? 1 : title.includes(normalizedQuery) ? 2 : 3;
      return score(titleA) - score(titleB) || Date.parse(b.created_at) - Date.parse(a.created_at);
    }).slice(0, 80);
  }

  async getById(id: string): Promise<CommunityCatalogItem | null> {
    const cached = this.byIdCache.get(id);
    if (cached && cached.expiresAt > Date.now()) return cached.data;
    const inFlight = this.byIdInFlight.get(id);
    if (inFlight) return inFlight;

    const generation = this.cacheGeneration;
    let promise!: Promise<CommunityCatalogItem | null>;
    promise = (async () => {
      try {
        const { data, error } = await this.supabase.client
          .from(this.table)
          .select('*')
          .eq('id', id)
          .maybeSingle();

        if (error) throw error;
        const result = data as CommunityCatalogItem | null;
        if (generation === this.cacheGeneration) {
          this.byIdCache.set(id, { expiresAt: Date.now() + CommunityCatalogService.TTL_MS, data: result });
        }
        return result;
      } finally {
        if (this.byIdInFlight.get(id) === promise) this.byIdInFlight.delete(id);
      }
    })();
    this.byIdInFlight.set(id, promise);
    return promise;
  }

  async create(input: CreateCommunityItemInput) {
    const { data: authData, error: authError } =
      await this.supabase.client.auth.getUser();

    if (authError || !authData.user) {
      throw new Error('Inicia sesión para añadir una ficha.');
    }

    const userId = authData.user.id;
    const title = input.title.trim();

    if (!title) {
      throw new Error('Escribe un título antes de continuar.');
    }

    // Primera barrera: comprobación por ID de TMDB.
    if (input.tmdb_id && (input.category === 'movie' || input.category === 'tv')) {
      const existingByTmdb = await this.findByTmdbId(
        input.tmdb_id,
        input.category
      );

      if (existingByTmdb) {
        throw new Error(`DUPLICATE:${existingByTmdb.id}`);
      }
    }

    // Segunda barrera: título y año.
    if (input.category === 'movie' || input.category === 'tv') {
      const existingByTitle = await this.findExactTitle(
        title,
        input.release_year ?? null,
        input.category
      );

      if (existingByTitle) {
        throw new Error(`DUPLICATE:${existingByTitle.id}`);
      }
    }

    const slug = this.categorySlug(input.category);

    let posterUrl: string | null = null;
    let uploadedPath: string | null = null;

    if (input.poster) {
      this.validatePoster(input.poster);

      const ext =
        input.poster.type === 'image/png'
          ? 'png'
          : input.poster.type === 'image/webp'
            ? 'webp'
            : 'jpg';

      uploadedPath = `${userId}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await this.supabase.client.storage
        .from(this.bucket)
        .upload(uploadedPath, input.poster, {
          contentType: input.poster.type,
          upsert: false,
          cacheControl: '3600',
        });

      if (uploadError) throw uploadError;

      posterUrl = this.supabase.client.storage
        .from(this.bucket)
        .getPublicUrl(uploadedPath).data.publicUrl;
    }

    const { data, error } = await this.supabase.client
      .from(this.table)
      .insert({
        created_by: userId,
        category_slug: slug,
        content_type: input.category,
        title,
        original_title: input.original_title?.trim() || null,
        release_year: input.release_year ?? null,
        overview: input.overview?.trim() || null,
        poster_url: posterUrl,
        country: input.country?.trim() || null,
        genres: input.genres ?? [],
        tmdb_id: input.tmdb_id ?? null,
        details: input.details ?? {},
      })
      .select('*')
      .single();

    if (error) {
      if (uploadedPath) {
        await this.supabase.client.storage
          .from(this.bucket)
          .remove([uploadedPath]);
      }

      if ((error as any).code === '23505') {
        // Recuperar la ficha que ha provocado el conflicto.
        if (input.tmdb_id) {
          const duplicate = await this.findByTmdbId(
            input.tmdb_id,
            input.category
          );

          if (duplicate) {
            throw new Error(`DUPLICATE:${duplicate.id}`);
          }
        }

        const duplicate = await this.findExactTitle(
          title,
          input.release_year ?? null,
          input.category
        );

        if (duplicate) {
          throw new Error(`DUPLICATE:${duplicate.id}`);
        }

        throw new Error('Esta ficha ya existe en el catálogo.');
      }

      throw error;
    }

    this.invalidateCaches();
    return data as CommunityCatalogItem;
  }

  async update(id: string, input: CreateCommunityItemInput): Promise<CommunityCatalogItem> {
    const { data: authData, error: authError } = await this.supabase.client.auth.getUser();
    const user = authData.user;
    if (authError || !user) throw new Error('Inicia sesión para editar esta ficha.');

    const title = input.title.trim();
    if (!title) throw new Error('Escribe un título antes de continuar.');

    const { data: existing, error: readError } = await this.supabase.client
      .from(this.table)
      .select('id,created_by,poster_url')
      .eq('id', id)
      .maybeSingle();
    if (readError) throw readError;
    if (!existing) throw new Error('No hemos encontrado esta ficha.');
    if (existing.created_by !== user.id) {
      throw new Error('Solo quien creó esta ficha puede editarla.');
    }

    let uploadedPath: string | null = null;
    let posterUrl = existing.poster_url as string | null;
    if (input.poster) {
      this.validatePoster(input.poster);
      const ext = input.poster.type === 'image/png' ? 'png' : input.poster.type === 'image/webp' ? 'webp' : 'jpg';
      uploadedPath = `${user.id}/${crypto.randomUUID()}.${ext}`;
      const { error } = await this.supabase.client.storage.from(this.bucket).upload(uploadedPath, input.poster, {
        contentType: input.poster.type,
        upsert: false,
        cacheControl: '3600',
      });
      if (error) throw error;
      posterUrl = this.supabase.client.storage.from(this.bucket).getPublicUrl(uploadedPath).data.publicUrl;
    } else if (input.removePoster) {
      posterUrl = null;
    }

    const { data, error } = await this.supabase.client
      .from(this.table)
      .update({
        category_slug: input.category_slug ?? this.categorySlug(input.category),
        content_type: input.content_type ?? input.category,
        title,
        original_title: input.original_title?.trim() || null,
        release_year: input.release_year ?? null,
        overview: input.overview?.trim() || null,
        poster_url: posterUrl,
        country: input.country?.trim() || null,
        genres: input.genres ?? [],
        tmdb_id: input.tmdb_id ?? null,
        details: input.details ?? {},
      })
      .eq('id', id)
      .eq('created_by', user.id)
      .select('*')
      .maybeSingle();

    if (error || !data) {
      if (uploadedPath) await this.supabase.client.storage.from(this.bucket).remove([uploadedPath]);
      if (error) throw error;
      throw new Error('No se pudo guardar la ficha. Comprueba que sigues siendo su creador.');
    }

    const oldPath = this.storagePathForUser(existing.poster_url as string | null, user.id);
    if (oldPath && oldPath !== uploadedPath && (input.poster || input.removePoster)) {
      const { error: removeError } = await this.supabase.client.storage.from(this.bucket).remove([oldPath]);
      if (removeError) console.warn('La ficha se guardó, pero no se pudo retirar la portada anterior de Storage.', removeError);
    }

    this.invalidateCaches();
    return data as CommunityCatalogItem;
  }

  private storagePathForUser(url: string | null, userId: string): string | null {
    if (!url) return null;
    const marker = `/storage/v1/object/public/${this.bucket}/`;
    const index = url.indexOf(marker);
    if (index < 0) return null;
    const path = decodeURIComponent(url.slice(index + marker.length));
    return path.startsWith(`${userId}/`) ? path : null;
  }

  private validatePoster(file: File) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('La imagen debe ser JPG, PNG o WEBP.');
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error('La imagen no puede superar los 5 MB.');
    }
  }

  private normalize(value: string): string {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLocaleLowerCase();
  }

  private escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, '\\$&');
  }
}
