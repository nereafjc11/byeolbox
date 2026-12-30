
import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export type CatalogSection =
  | 'movie'
  | 'tv'
  | 'anime'
  | 'variety';

export type CountryFilter =
  | 'all'
  | 'korea'
  | 'china'
  | 'japan'
  | 'thailand'
  | 'international';

export type VarietyFormat =
  | 'all'
  | 'reality'
  | 'talk'
  | 'documentary';

export interface CatalogItem {
  id: number;
  title?: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  original_language: string;
  origin_country?: string[];
  genre_ids?: number[];
  popularity?: number;
}

export interface CatalogResponse {
  page: number;
  results: CatalogItem[];
  total_pages: number;
  total_results: number;
}

export interface PersonItem {
  id: number;
  name: string;
  known_for_department?: string;
  profile_path: string | null;
  known_for?: CatalogItem[];
  popularity?: number;
}

export interface PersonSearchResponse {
  page: number;
  results: PersonItem[];
  total_pages: number;
  total_results: number;
}

@Injectable({
  providedIn: 'root'
})
export class TmdbService {
  private readonly imageBaseUrl =
    'https://image.tmdb.org/t/p/';

  private static readonly TTL_MS = 5 * 60_000;
  private static readonly MAX_ENTRIES = 100;
  private readonly cache = new Map<string, { expiresAt: number; value: unknown }>();
  private readonly inFlight = new Map<string, Promise<unknown>>();

  constructor(
    private supabaseService: SupabaseService
  ) {}

  private async invokeCached<T>(body: Record<string, unknown>, errorLabel: string): Promise<T> {
    const key = JSON.stringify(body);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.value as T;
    if (cached) this.cache.delete(key);
    const pending = this.inFlight.get(key);
    if (pending) return pending as Promise<T>;

    let promise!: Promise<T>;
    promise = (async () => {
      try {
        const { data, error } = await this.supabaseService.client.functions.invoke('super-task', { body });
        if (error) {
          console.error(errorLabel, error);
          throw error;
        }
        if (data !== null && data !== undefined) {
          this.cache.set(key, { expiresAt: Date.now() + TmdbService.TTL_MS, value: data });
          while (this.cache.size > TmdbService.MAX_ENTRIES) {
            const oldest = this.cache.keys().next().value;
            if (oldest === undefined) break;
            this.cache.delete(oldest);
          }
        }
        return data as T;
      } finally {
        if (this.inFlight.get(key) === promise) this.inFlight.delete(key);
      }
    })();
    this.inFlight.set(key, promise);
    return promise;
  }

  // =====================================
  // BÚSQUEDA POR TÍTULO
  // =====================================

  async search(
    query: string,
    type: 'movie' | 'tv' = 'movie',
    page = 1
  ): Promise<CatalogItem[]> {
    const data = await this.invokeCached<{ results?: CatalogItem[] }>({ action: 'search', query, type, page, language: 'es-ES' }, 'Error buscando en TMDB:');
    return data?.results ?? [];
  }

  // =====================================
  // BÚSQUEDA DE PERSONAS
  // =====================================

  async searchPeople(
    query: string,
    page = 1
  ): Promise<PersonSearchResponse> {
    return this.invokeCached<PersonSearchResponse>({ action: 'personSearch', query, page }, 'Error buscando personas en TMDB:');
  }

  // =====================================
  // DESCUBRIR CATÁLOGO
  // =====================================

  async discover(
    section: CatalogSection = 'movie',
    country: CountryFilter = 'all',
    format: VarietyFormat = 'all',
    page = 1,
    year?: number | null,
    personId?: number | null
  ): Promise<CatalogResponse> {
    return this.invokeCached<CatalogResponse>({ action: 'discover', section, country, format, page, year: year ?? null, personId: personId ?? null, language: 'es-ES' }, 'Error cargando el catálogo:');
  }

  // =====================================
  // DETALLES DE PELÍCULA O SERIE
  // =====================================

  async getDetails(
    id: number,
    type: 'movie' | 'tv' = 'movie'
  ): Promise<any> {
    return this.invokeCached<any>({ action: 'details', id, type, language: 'es-ES' }, 'Error cargando la ficha:');
  }

  // =====================================
  // IMÁGENES
  // =====================================

  getPoster(
    path: string | null,
    size = 'w500'
  ): string {
    return path
      ? `${this.imageBaseUrl}${size}${path}`
      : 'assets/images/no-poster.png';
  }

  getBackdrop(
    path: string | null,
    size = 'w1280'
  ): string {
    return path
      ? `${this.imageBaseUrl}${size}${path}`
      : '';
  }

  getProfile(
    path: string | null,
    size = 'w185'
  ): string {
    return path
      ? `${this.imageBaseUrl}${size}${path}`
      : 'assets/images/no-avatar.png';
  }
}
