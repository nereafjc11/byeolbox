# Byeolbox Investigation Report

## 1. Buscador: término arrastra entre catálogos

### Global Search State Management

**Service**: `src/app/services/global-search.service.ts`
- Uses a `ReplaySubject<string>(1)` called `searchSubject` to broadcast search queries
- `search$(observable)` exposes the subject for subscription
- `lastQuery` private variable tracks the last query
- `currentQuery` getter returns `lastQuery`
- `search(query: string)` normalizes (trim + toLowerCase) and broadcasts via `searchSubject.next(normalizedQuery)`
- The subject has a `debounceTime(350)` + `distinctUntilChanged()` in `main-layout.ts` (line 113-115) before `runGlobalSearch()` is called

**Main Layout Search Flow** (`src/app/layout/main-layout/main-layout.ts`):
- `onGlobalSearchChange()` (line 139-152): Tracks `globalQuery` via `[(ngModel)]`, sets `searchOpen` state, sends query to `searchInput` subject
- `runGlobalSearch(query)` (line 182-227): Makes parallel API calls to:
  - `tmdbService.search(query, 'movie')` 
  - `tmdbService.search(query, 'tv')`
  - `tmdbService.searchPeople(query)`
  - Supabase profiles search
  - `communityCatalogService.search(query)`
- Results stored in component variables: `movieResults`, `tvResults`, `catalogResults`, `peopleResults`, `userResults`
- `hasSearchResults` getter checks if any result arrays have items

**Route Parameter Handling** (`src/app/app.routes.ts`):
- Route `/buscar` with query param `q` for the search term
- `main-layout.ts` routeQuerySubscription (line 116-121): Subscribes to `route.queryParamMap`, sets `globalQuery` from params when URL starts with `/buscar`

**Search Dropdown Results** (`src/app/layout/main-layout/main-layout.html`):
- Community catalog items (fichas) appear under "Fichas de Byeolbox" section
- TMDB movies/series appear under respective sections
- People and users appear in their sections

### Catalog Search Parameters

**Community Catalog Service** (`src/app/services/community-catalog.service.ts`):
- `search(query: string)` (line 178-214): Normalizes query, searches across 8 categories (movie, tv, music, book, skincare, fashion, travel, other)
- Uses `ilike` with escaped pattern on title, original_title, overview, country, content_type, category_slug, genres, and details text
- Returns up to 80 matches sorted by relevance

**TMDB Search** (`src/app/services/tmdb.service.ts` - not fully inspected but used via `tmdbService.search(query, 'movie')` and `tmdbService.search(query, 'tv')`)

### Files to check for search state:
- `src/app/services/global-search.service.ts` - search state management
- `src/app/layout/main-layout/main-layout.ts` - search orchestration
- `src/app/layout/main-layout/main-layout.html` - search UI template
- `src/app/pages/busqueda-resultados/busqueda-resultados.ts` - search results page (separate route)
- `src/app/services/community-catalog.service.ts` - catalog search

---

## 2. Favoritos: actualización inmediata

### Favorites Implementation

**Service**: `src/app/services/favorites.service.ts`
- `addFavorite(content: ContentReference): Promise<ContentFavorite>` (line 21-46)
  - Upserts into `content_favorites` Supabase table
  - On conflict: `user_id,content_source,content_type,content_id`
  - Returns the saved favorite record
- `removeFavorite(content: ContentReference): Promise<void>` (line 48-62)
  - Deletes from `content_favorites` where user_id, content_source, content_type, content_id match
- `isFavorite(content: ContentReference, userId?: string): Promise<boolean>` (line 64-82)
  - Checks if a content item is favorited by user
- `getMyFavorites(): Promise<ContentFavorite[]>` (line 84-96)
  - Retrieves all favorites for the current user, ordered by `created_at` descending

**Interface**: `ContentFavorite` (line 6-13)
```typescript
export interface ContentFavorite {
  id: string;
  user_id: string;
  content_source: 'tmdb' | 'community';
  content_type: string;
  content_id: string;
  created_at: string;
}
```

### Favorites Page Update Flow

**Favoritos page** (`src/app/pages/favoritos/favoritos.ts`):
- `removeFavorite(item: FavoriteView, event: Event)` (line 173-179): 
  - Shows confirmation modal (sets `showRemoveConfirm = true`)
  - Does NOT immediately remove from UI - waits for user confirmation
- `confirmRemoveFavorite()` (line 188-213):
  - Calls `favoritesService.removeFavorite({ source, type, id })`
  - **Immediately filters out the item from local state**: `this.items = this.items.filter((current) => current.id !== item.id)` (line 202)
  - Then calls `applyFilterAndSort()` to update `filteredItems`
  - This is an **optimistic update** strategy - the UI updates immediately after the API call succeeds, before confirming with the user

**Favoritos page template** (`src/app/pages/favoritos/favoritos.html`):
- Each favorite card has a "Quitar de favoritos" button (line 43-44)
- Button shows "Quitando..." while `removingId === item.id`
- On click, triggers the confirmation flow rather than immediate removal

### Optimization Note
The favorites page uses optimistic updating - the item is removed from the local `items` array immediately after the Supabase delete succeeds, giving the appearance of immediate update even though the API call is async.

---

## 3. Favoritos: botón "Quitar de favoritos"

### Where the button exists

**Favorites Card Page** (`src/app/pages/favoritos/favoritos.html`):
- Line 43-44: `<button type="button" class="remove-button" [disabled]="removingId === item.id" (click)="removeFavorite(item, $event)">{{ removingId === item.id ? 'Quitando...' : 'Quitar de favoritos' }}</button>`
- This button is present on each favorite card in the favorites list
- When clicked, it opens a confirmation modal rather than removing immediately

**Community Detail Page** (`src/app/pages/ficha-comunidad/ficha-comunidad.html`):
- Line 55: `<button type="button" class="favorite" [class.active]="favorite" [disabled]="favoriteLoading" (click)="toggleFavorite()" [attr.aria-pressed]="favorite" [attr.aria-label]="favorite ? 'Quitar de favoritos' : 'Añadir a favoritos'">`
- This button works correctly - shows "Quitar de favoritos" when favorited, "Añadir a favoritos" when not

**Content Detail Page** (`src/app/pages/contenido-detalle/contenido-detalle.html`):
- Line 52-55: `<button type="button" class="favorite-button" [class.active]="isFavorite" [disabled]="favoriteLoading" (click)="toggleFavorite()">{{ isFavorite ? 'En tus favoritos' : 'Añadir a favoritos' }}</button>`
- Also works correctly

### Why it "works in detail page but not on cards"

The issue is about **search result cards** and **explore cards**, not the favorites page cards.

**Search Result Cards** (`src/app/pages/busqueda-resultados/busqueda-resultados.html`):
- Line 40: `<a class="result-card" [routerLink]="result.route">`
- No favorite button/heart icon present on search result cards
- The card only shows image, title, subtitle, and description

**Explore Content Cards** (`src/app/pages/explorar/explorar.html`):
- Community cards (line 33-49): Have join/follow buttons but no favorite heart
- Recommendation cards (line 72-80): Have no favorite button
- Creator cards (line 98-105): Have follow button but no favorite

**Home Post Cards** (`src/app/pages/home/home.html`):
- Have a heart like button (line 219-222): `<button *ngIf="post.type === 'post'" type="button" [class.liked]="post.liked" [attr.aria-label]="(post.liked ? 'Quitar Me gusta' : 'Me gusta') + ', ' + (post.likeCount || 0)" (click)="toggleLike(post)">`
- This is a "like" (post_likes), not a "favorite" (content_favorites)
- Different heart icon usage

### Summary
- **"Quitar de favoritos" button EXISTS on favorites page cards** (favoritos.html) but uses a confirmation modal before removing
- **"Quitar de favoritos" button EXISTS on ficha-comunidad detail page** (ficha-comunidad.html line 55) and works directly
- **"Quitar de favoritos" button EXISTS on contenido-detalle detail page** (contenido-detalle.html line 52-55) and works directly
- **NO favorite button on search result cards** (busqueda-resultados.html) - these are read-only result displays
- **NO favorite button on explore cards** (explorar.html) - these show community clubs, recommendations, creators
- The favorites page card button is intentionally wrapped in a confirmation dialog for safety

---

## 4. Idioma y fechas

### Category Labels

**Category Mappings** (`src/app/services/category.service.ts`):
- `CATEGORY_MAPPINGS` constant (line 15-43): Complete mapping of slugs to Spanish names and IcoMoon classes
  - Examples: `movie` → "Película", `tv` → "Serie", `music` → "Música", `book` → "Libro"
  - Includes many custom/alias slugs: `musica`, `musica_music`, `skincare_es`, `cuidado_piel`, `belleza`, `belleza_y_estilo`, `moda`, `moda_y_estilo`, `libros`, `lectura`, etc.
- `normalizeCategoryName(slug: string): string` (line 46-68): Normalizes a slug to Spanish name
  - First tries exact match, then substring match, then capitalizes original slug
- `getCategoryIcoMoonClass(slug: string): string` (line 71-90): Gets IcoMoon icon class for a category

**Usage in Components**:

1. **Home page** (`src/app/pages/home/home.ts`):
   - `getCategoryIcon(category: any)` (line 134-177): Uses `normalizeCategoryName()` then maps to IcoMoon icons
   - `getCategoryRoute(category: any)` (line 179-241): Uses `normalizeCategoryName()` for route generation

2. **Explorar page** (`src/app/pages/explorar/explorar.ts`):
   - `getCategoryRoute(category: Category)` (line 261-283): Uses similar normalization
   - `getCategoryIcon(category: Category)` (line 320-329): Maps category to IcoMoon icon

3. **Búsqueda resultados** (`src/app/pages/busqueda-resultados/busqueda-resultados.ts`):
   - `categoryLabels` private record (line 38-47): Hardcoded labels
     ```typescript
     private readonly categoryLabels: Record<CommunityCategory, string> = {
       movie: 'Películas',
       tv: 'Series',
       music: 'Música',
       book: 'Libros',
       skincare: 'Skincare',
       fashion: 'Moda y estilo',
       travel: 'Viajes',
       other: 'Otros',
     };
     ```
   - `categoryLabel(category: CommunityCategory): string` (line 206-208): Returns label from this record
   - `availableFilters` getter (line 189-197): Uses `categoryLabels` to generate filter options

4. **Ficha comunidad** (`src/app/pages/ficha-comunidad/ficha-comunidad.ts`):
   - `categoryLabel` getter (line 156-164): Uses fallback record
     ```typescript
     const fallback: Record<string, string> = {
       movie: 'Películas', tv: 'Series', book: 'Libros', music: 'Música',
       skincare: 'Skincare y belleza', fashion: 'Moda y estilo', travel: 'Viajes',
       other: 'Otros contenidos', movies: 'Películas y series', books: 'Libros',
       beauty: 'Skincare y belleza', fashion_style: 'Moda y estilo',
     };
     ```
   - Returns `this.categoryName || fallback[slug] || 'Otros contenidos'`

5. **Community detail page** (`src/app/pages/comunidad-detalle/comunidad-detalle.ts`):
   - Not category labels per se, but uses category names from club data

6. **Favoritos page** (`src/app/pages/favoritos/favoritos.ts`):
   - Uses `item.type` to display "Serie", "Película", or the type directly (line 41 in template):
     `<span class="meta">{{ item.type === 'tv' ? 'Serie' : item.type === 'movie' ? 'Película' : item.type }}</span>`

### Date Formatting

**Category service pipes/functions** (`src/app/services/category.service.ts`):
- `formatDateSpanish(dateString: string | null | undefined): string` (line 105-121)
  - Uses `Intl.DateTimeFormat('es-ES', { year: 'numeric', month: 'long', day: 'numeric' })`
  - Format: "30 de diciembre de 2026"
- `formatRelativeTimeSpanish(dateString: string | null | undefined): string` (line 124-164)
  - Relative time: "hace X días", "en X días", "hace X semanas", "hace X meses", "hace X años"
  - "hoy", "ayer", "mañana"

**Home page date formatting** (`src/app/pages/home/home.html`):
- `{{ post.created_at | date:'short' }}` (line 141, 152, 153, 230, 252, 266, 270, 323, 328, 341, 352): Uses Angular DatePipe with 'short' format
- `{{ entry.created_at | date:'d MMM yyyy' }}` (line 280, 323, 352 in profile.html): Custom date pipe

**Profile page date formatting** (`src/app/pages/profile/profile.html`):
- `{{ formatDate(post.created_at) }}` (line 123 in comunidad-detalle.html) - uses `formatDate(value: string): string` method that does `new Date(value).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' })`

**Ficha comunidad date formatting** (`src/app/pages/ficha-comunidad/ficha-comunidad.ts`):
- `date(value: string): string` (line 469): `new Date(value).toLocaleDateString('es-ES',{day:'numeric',month:'long',year:'numeric'})`

**Búsqueda resultados** - No direct date formatting, but shows items with created dates in metadata

**Explorar page** - No direct date formatting in the template

### Files to check for categories/dates:
- `src/app/services/category.service.ts` - Category mappings, normalization, date formatting
- `src/app/pages/busqueda-resultados/busqueda-resultados.ts` - categoryLabels
- `src/app/pages/ficha-comunidad/ficha-comunidad.ts` - categoryLabel getter, date function
- `src/app/pages/home/home.html` - date pipe usage
- `src/app/pages/explorar/explorar.ts` - getRecommendationType, getCategoryIcon
- `src/app/pages/profile/profile.html` - various date formats

---

## 5. Modo oscuro: Inicio - Greeting appears in purple on purple background

### The Issue

In the home page (`src/app/pages/home/home.html` line 4):
```html
<h1>¡Hola, {{ displayName || 'de nuevo' }}! </h1>
```

The greeting text appears in purple on a purple background, which is a **CSS styling issue** in dark mode.

### Root Cause Analysis

**Main Layout CSS** (`src/app/layout/main-layout/main-layout.css` - binary file, could not read directly):
- The dark theme is applied via `.app-shell.dark-theme` class
- The header/topbar has background colors that may be purple in dark mode
- The home page heading style may inherit problematic colors

**Home page CSS** (`src/app/pages/home/home.css` - binary file):
- The `.bb-page-heading` class styles the heading
- The `h1` inside may have color properties that conflict with dark theme

**Color Variables** (from `AGENTS.md`):
- Brand colors: `#3B1E4A` (dark purple), `#7A4F8A` (lighter purple), `#B898BC` (very light purple), `#E7D5EA` (near-white), `#F7F2F9` (white)
- Dark theme primary background: `#493052`

**Likely Issue**: The topbar/header in dark mode has a purple background (`#3B1E4A` or `#493052`), and the home page heading text color is either:
1. Not explicitly set, inheriting a purple color
2. Set to a color that contrasts on light mode but not on dark mode
3. The `main-layout.css` has `.app-shell.dark-theme` styles that affect the home page

### Investigation Needs

1. Check `src/app/layout/main-layout/main-layout.css` for dark theme header styles
2. Check `src/app/pages/home/home.css` for heading color styles
3. Verify the `.topbar` or `.header` background color in dark mode
4. Verify the `h1` color inheritance in the home page context

### Quick Fix Hypothesis
The home page `h1` element needs a specific color utility that contrasts with the dark purple topbar background. The text `¡Hola, {{ displayName }}!` is inside `<header class="bb-page-heading">` which may not have proper dark theme overrides.

---

## 6. List of ALL Angular Services, Components, and Pipes

### SERVICES

| Service File | Purpose |
|---|---|
| `src/app/services/global-search.service.ts` | Global search state management via ReplaySubject |
| `src/app/services/favorites.service.ts` | Add/remove/check favorites via Supabase `content_favorites` table |
| `src/app/services/categories.service.ts` | Get active categories, category mappings & normalization |
| `src/app/services/category.service.ts` | `CATEGORY_MAPPINGS`, `normalizeCategoryName()`, `getCategoryIcoMoonClass()`, `formatCountSpanish()`, `formatDateSpanish()`, `formatRelativeTimeSpanish()` |
| `src/app/services/community-catalog.service.ts` | Community catalog search, getById, list, create, update |
| `src/app/services/tmdb.service.ts` | TMDB API integration (search, details, posters) - used by search and detail pages |
| `src/app/services/supabase.service.ts` | Supabase client wrapper, auth, getCurrentUser |
| `src/app/services/user-preferences.service.ts` | User preferences management |
| `src/app/services/user-settings.service.ts` | User settings |
| `src/app/services/profile.service.ts` | Profile data, social actions (follow/unfollow) |
| `src/app/services/clubs.service.ts` | Community club management |
| `src/app-services/avatar.service.ts` | Avatar image handling |
| `src/app-services/reviews.service.ts` | Content reviews management |
| `src/app-services/lists.service.ts` | User lists management |

### COMPONENTS

| Component File | Module/Path | Purpose |
|---|---|---|
| `src/app/layout/main-layout/main-layout.ts` | `app-main-layout` | Main layout with sidebar, header, global search, theme toggle |
| `src/app/layout/main-layout/main-layout.html` | | Template with search dropdown, navigation, user profile |
| `src/app/pages/home/home.ts` | `app-home` | Home page with activity feed, discovery, categories |
| `src/app/pages/home/home.html` | | Template with posts, favorites, compose form |
| `src/app/pages/explorar/explorar.ts` | `app-explorar` | Explore page with communities, recommendations, creators |
| `src/app/pages/explorar/explorar.html` | | Template with search, tabs, category tiles |
| `src/app/pages/busqueda-resultados/busqueda-resultados.ts` | `app-busqueda-resultados` | Search results page |
| `src/app/pages/busqueda-resultados/busqueda-resultados.html` | | Template with result cards and filters |
| `src/app/pages/favoritos/favoritos.ts` | `app-favoritos` | Favorites page listing user's favorite content |
| `src/app/pages/favoritos/favoritos.html` | | Template with favorite cards and remove buttons |
| `src/app/pages/contenido-detalle/contenido-detalle.ts` | `app-contenido-detalle` | TMDB movie/series detail page |
| `src/app/pages/contenido-detalle/contenido-detalle.html` | | Template with hero section, favorite button, reviews |
| `src/app/pages/ficha-comunidad/ficha-comunidad.ts` | `app-ficha-comunidad` | Community catalog item detail page |
| `src/app/pages/ficha-comunidad/ficha-comunidad.html` | | Template with favorite button, reviews, lists |
| `src/app/pages/peliculas-series/peliculas-series.ts` | `app-peliculas-series` | Movies/series listing page |
| `src/app/pages/profile/profile.ts` | `app-profile` | User profile page |
| `src/app/pages/profile/profile.html` | | Template with profile stats, activity, social lists |
| `src/app/pages/comunidad-detalle/comunidad-detalle.ts` | `app-comunidad-detalle` | Community club detail page |
| `src/app/pages/anadir-ficha/anadir-ficha.ts` | `app-anadir-ficha` | Add new community item modal |
| `src/app/pages/listas/listas.ts` | `app-listas` | User's lists page |
| `src/app/pages/preferences/preferences.ts` | `app-preferences` | User preferences page |
| `src/app/pages/login/login.ts` | `app-login` | Auth login/register page |
| `src/app/layout/breadcrumbs/breadcrumbs.ts` | `app-breadcrumbs` | Breadcrumbs component |
| `src/app/layout/identity-header/identity-header.ts` | `app-identity-header` | Header with avatar, name, actions |
| `src/app/layout/content-detail-layout/content-detail-layout.ts` | | Layout wrapper for content detail pages |

### PIPES

No standalone Angular pipes defined in the project. Date/category formatting is done via:

1. **Category service exported functions** (not Angular pipes, but reusable functions):
   - `formatDateSpanish(dateString)` - full Spanish date
   - `formatRelativeTimeSpanish(dateString)` - relative time
   - `normalizeCategoryName(slug)` - category name normalization
   - `getCategoryIcoMoonClass(slug)` - IcoMoon icon class
   - `formatCountSpanish(count, singular, plural)` - pluralized count

2. **Angular built-in pipes used in templates**:
   - `date:'short'` - Angular DatePipe for short date format
   - `date:'d MMM yyyy'` - Angular DatePipe for day-month-year format
   - `number:'1.1-1'` - Angular NumberPipe for rating display
   - `async` - *possibly used but not observed in inspected files*

3. **Custom methods in components** that replicate pipe functionality:
   - `home.ts`: `getReviewDate()` - custom relative date
   - `comunidad-detalle.ts`: `formatDate()` - custom date formatting
   - `profile.ts`: `contentTypeLabel()` - category label

### Key Observations

- **No custom Angular pipes** declared in `pipes/` directory (was empty)
- **Formatting logic** is distributed: some in services (`category.service.ts`), some in component methods, some in templates using Angular pipes
- **Category normalization** is centralized in `category.service.ts` but re-implemented in component methods (`home.ts.getCategoryIcon()`, `explorar.ts.getCategoryRoute()`, `ficha-comunidad.ts.categoryLabel()`)
- **Date formatting** is similarly distributed: `category.service.ts` has Spanish formatting functions, but components use Angular DatePipe or custom methods
