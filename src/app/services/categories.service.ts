
import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

@Injectable({
  providedIn: 'root'
})
export class CategoriesService {

  private cachedCategories: Category[] | null = null;
  private inFlight: Promise<Category[]> | null = null;

  constructor(
    private supabaseService: SupabaseService
  ) {}

  /**
   * Obtiene todas las categorias activas
   * ordenadas por su posicion.
   */
  getActiveCategories(): Promise<Category[]> {
    if (this.cachedCategories) return Promise.resolve(this.cachedCategories);
    if (this.inFlight) return this.inFlight;

    this.inFlight = (async () => {
      try {
        const { data, error } = await this.supabaseService.client
          .from('categories')
          .select('id, name, slug, description, sort_order')
          .eq('is_active', true)
          .order('sort_order', { ascending: true });

        if (error) {
          console.error('Error al obtener categorias:', error);
          throw error;
        }

        this.cachedCategories = data ?? [];
        return this.cachedCategories;
      } catch (e) {
        this.cachedCategories = null;
        throw e;
      } finally {
        this.inFlight = null;
      }
    })();

    return this.inFlight;
  }
}
