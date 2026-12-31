import { Injectable } from '@angular/core';

/**
 * Servicio unificado para normalización y traducción de categorías.
 * Mantiene coherencia en toda la aplicación Byeolbox.
 */

export interface CategoryMapping {
  slug: string;
  spanishName: string;
  icoMoonClass: string;
}

/** Mapeo completo de slugs a nombres en español e iconos IcoMoon */
export const CATEGORY_MAPPINGS: CategoryMapping[] = [
  { slug: 'movie', spanishName: 'Película', icoMoonClass: 'bo-cinema' },
  { slug: 'tv', spanishName: 'Serie', icoMoonClass: 'bo-tv' },
  { slug: 'music', spanishName: 'Música', icoMoonClass: 'bo-headphones' },
  { slug: 'book', spanishName: 'Libro', icoMoonClass: 'bo-book' },
  { slug: 'skincare', spanishName: 'Cuidado de la piel', icoMoonClass: 'bo-flask-connection' },
  { slug: 'fashion', spanishName: 'Moda y estilo', icoMoonClass: 'bo-shirts' },
  { slug: 'travel', spanishName: 'Viajes', icoMoonClass: 'bo-map' },
  { slug: 'other', spanishName: 'Otros', icoMoonClass: 'bo-grid' },

  // Slugs personalizados de Byeolbox (compatibilidad)
  { slug: 'musica', spanishName: 'Música', icoMoonClass: 'bo-headphones' },
  { slug: 'musica_music', spanishName: 'Música', icoMoonClass: 'bo-music' },
  { slug: 'skincare_es', spanishName: 'Cuidado de la piel', icoMoonClass: 'bo-flask-connection' },
  { slug: 'cuidado_piel', spanishName: 'Cuidado de la piel', icoMoonClass: 'bo-flask-connection' },
  { slug: 'belleza', spanishName: 'Belleza', icoMoonClass: 'bo-star' },
  { slug: 'belleza_y_estilo', spanishName: 'Belleza y estilo', icoMoonClass: 'bo-star' },
  { slug: 'moda', spanishName: 'Moda y estilo', icoMoonClass: 'bo-shirts' },
  { slug: 'estilo', spanishName: 'Moda y estilo', icoMoonClass: 'bo-shirts' },
  { slug: 'moda_y_estilo', spanishName: 'Moda y estilo', icoMoonClass: 'bo-shirts' },
  { slug: 'libros', spanishName: 'Libros', icoMoonClass: 'bo-book' },
  { slug: 'lectura', spanishName: 'Libros', icoMoonClass: 'bo-book' },
  { slug: 'movie_title', spanishName: 'Películas y series', icoMoonClass: 'bo-cinema' },
  { slug: 'peliculas_series', spanishName: 'Películas y series', icoMoonClass: 'bo-cinema' },
  { slug: 'series_peliculas', spanishName: 'Películas y series', icoMoonClass: 'bo-cinema' },
  { slug: 'viajes', spanishName: 'Viajes', icoMoonClass: 'bo-map' },
  { slug: 'viaje', spanishName: 'Viajes', icoMoonClass: 'bo-map' },
  { slug: 'anime', spanishName: 'Anime', icoMoonClass: 'bo-film' },
];

/** Obtiene el nombre en español de un slug de categoría */
export function normalizeCategoryName(slug: string): string {
  if (!slug) return 'Otros';

  const normalized = slug.trim().toLowerCase();

  // Buscar coincidencia exacta primero
  const exactMatch = CATEGORY_MAPPINGS.find(
    (m) => m.slug.toLowerCase() === normalized
  );
  if (exactMatch) return exactMatch.spanishName;

  // Buscar coincidencia por subcadena
  const substringMatch = CATEGORY_MAPPINGS.find(
    (m) => normalized.includes(m.slug.toLowerCase())
  );
  if (substringMatch) return substringMatch.spanishName;

  // Si no hay traducción, devolver slug original capitalizado
  return slug
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/** Obtiene la clase IcoMoon para una categoría */
export function getCategoryIcoMoonClass(slug: string): string {
  if (!slug) return '';

  const normalized = slug.trim().toLowerCase();

  // Buscar coincidencia exacta
  const exactMatch = CATEGORY_MAPPINGS.find(
    (m) => m.slug.toLowerCase() === normalized
  );
  if (exactMatch) return exactMatch.icoMoonClass;

  // Buscar coincidencia por subcadena
  const substringMatch = CATEGORY_MAPPINGS.find(
    (m) => normalized.includes(m.slug.toLowerCase())
  );
  if (substringMatch) return substringMatch.icoMoonClass;

  // Clase por defecto
  return 'bo-compass';
}

/** Formatea un número con reglas de pluralización en español */
export function formatCountSpanish(
  count: number,
  singular: string,
  plural: string
): string {
  if (count === 1) {
    return `${count} ${singular}`;
  }
  return `${count} ${plural}`;
}

/** Formatea una fecha en español consistente */
export function formatDateSpanish(dateString: string | null | undefined): string {
  if (!dateString) return '';

  const date = new Date(dateString);

  // Verificar si es fecha inválida
  if (isNaN(date.getTime())) return dateString || '';

  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  };

  // Formato consistente: "30 de diciembre de 2026"
  return new Intl.DateTimeFormat('es-ES', options).format(date);
}

/** Formatea un tiempo relativo en español (hace X, en X, etc.) */
export function formatRelativeTimeSpanish(dateString: string | null | undefined): string {
  if (!dateString) return '';

  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    // Futuro
    const futureDays = Math.abs(diffDays);
    if (futureDays === 0) return 'mañana';
    if (futureDays === 1) return 'mañana';
    return `en ${futureDays} días`;
  }

  if (diffDays === 0) {
    return 'hoy';
  }

  if (diffDays === 1) {
    return 'ayer';
  }

  if (diffDays < 7) {
    return `hace ${diffDays} días`;
  }

  if (diffDays < 30) {
    const weeks = Math.floor(diffDays / 7);
    return `hace ${weeks} semanas`;
  }

  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return `hace ${months} meses`;
  }

  const years = Math.floor(diffDays / 365);
  return `hace ${years} años`;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
  spanishName: string;
  icoMoonClass: string;
}