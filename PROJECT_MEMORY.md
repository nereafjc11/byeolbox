# Byeolbox — Project Memory

## 1. Project overview

Byeolbox is an existing social discovery platform built with Angular, TypeScript, Supabase and Vercel.

Its purpose is to help people discover new interests, share recommendations, connect with other users and participate in communities.

Byeolbox is not just a catalogue. It should feel like a social platform combining discovery, inspiration and community.

## 2. Technology stack

- Angular
- TypeScript with strict checks
- Supabase for authentication, database and Storage
- Vercel for deployment

Preserve the existing architecture and inspect the implementation before making changes.

## 3. Product vision

Byeolbox brings different interests together in one place.

Main content categories:
- Movies and series
- Skincare and beauty
- Music
- Books
- Fashion and style
- Travel
- Other interests and hobbies

Users should be able to discover, save, rate, review and share content.

## 4. Main areas of the application

### Home

A social activity feed focused on:
- Activity from followed users and friends.
- New reviews and ratings.
- Recently created lists.
- Favorites and recommendations.
- Personal updates.

### Explore

A discovery space focused on:
- New creators and influencers.
- Communities.
- People to follow.
- Popular public lists.
- Recommendations and new interests.
- Content from users outside the existing social circle.

Explore must not simply duplicate category catalogue pages.

### Profiles

Personal spaces where users can share their interests, activity, lists and recommendations.

### Lists

Collections of saved and recommended content created by users.

### Communities

Spaces where users with shared interests can interact and discover recommendations.

> These descriptions represent product direction. Verify which features are currently implemented before treating them as completed functionality.

## 5. Brand identity

Byeolbox visual identity:

- `#3B1E4A`
- `#7A4F8A`
- `#B898BC`
- `#E7D5EA`
- `#F7F2F9`

Dark theme base: `#493052`.

Visual direction:
- Elegant, modern and friendly.
- Light backgrounds with subtle purple accents.
- Avoid excessive purple backgrounds.
- Maintain good contrast and accessibility.
- Responsive layouts.
- Preserve the existing logo, assets and IcoMoon icons.
- Support light and dark themes.

## 6. Technical architecture

- Single Angular CLI application.
- Application bootstrap: `src/main.ts`.
- Routes: `src/app/app.routes.ts`.
- Supabase client centralized in `src/app/services/supabase.service.ts`.
- Existing authentication and data services must be inspected before changes.

Do not assume database tables, columns, relationships or RLS policies without verification.

## 7. Agents

The project uses five OpenCode agents:

- `byeolbox-lead`: Main coordinator and user contact.
- `frontend`: Angular implementation.
- `backend`: Supabase and data operations.
- `ux-ui`: User experience and visual design.
- `qa-tester`: Read-only quality review.

The Lead coordinates tasks and reviews specialist results.

Avoid parallel edits to shared files. Coordinate file ownership before implementation.

## 8. Git and deployment restrictions

Mandatory rules:

- Never commit, push, pull, or synchronize changes with a remote.
- Never merge, rebase, cherry-pick, reset, clean, or change branches.
- Never create, modify, or delete branches.
- Git is read-only; only `git status`, `git diff`, `git log`, and `git branch --show-current` are permitted.
- Never deploy or publish to Vercel or any other service.
- Never modify Git configuration or credentials.
- Never discard or overwrite user changes without authorization.

All modifications must remain local. The user decides when to commit, push or deploy. These rules override conflicting task or agent instructions.

## 9. Supabase security

- Protect all credentials.
- Never expose service role keys.
- Do not invent database schema.
- Do not perform destructive operations.
- Do not modify production data or policies without explicit authorization.
- Prefer read-only inspection until the user authorizes otherwise.

## 10. Development workflow

Before implementing a task:

1. Read `AGENTS.md` and this file.
2. Inspect the existing implementation.
3. Identify the relevant components, services and routes.
4. Delegate specialist reviews when useful.
5. Coordinate shared files and interfaces.
6. Implement only the requested changes.
7. Run relevant checks.
8. Have QA review changes when appropriate.
9. Report modifications, checks and limitations.

## 11. Project status

Initial specialist review completed:

- Frontend reviewed the general Angular structure.
- Backend identified the centralized Supabase service.
- UX/UI aligned on the social discovery direction.
- QA confirmed there are no existing `*.spec.ts` files in the repository.

No implementation changes were made during that review.

The local repository does not contain a complete database schema or RLS policy definition.

## 12. Memory maintenance

Update this file when:

- A significant feature is implemented.
- A technical decision is confirmed.
- The architecture changes.
- A bug is fixed with an important lesson.
- A task is completed or a relevant limitation is discovered.

Keep confirmed facts separate from ideas, proposals and pending work.

Do not treat planned features as implemented features.

## 13. Catalog add flow status (2026-12-24)

- The add form at `/peliculas-series/anadir` now reads its `category` query parameter and, when it maps to an existing `CommunityCategory`, opens directly on that category without showing the category picker.
- The movies and series page passes its current `movie`/`tv` tab to the add form. Dynamic catalog pages already pass their current slug.
- The form heading and back/cancel destination now follow the resolved category.
- Catalog content types currently supported by the frontend model are `movie`, `tv`, `book`, `music`, `skincare`, `fashion`, `travel`, and `other`. Gastronomy and art are not confirmed in the frontend or repository database schema.
- The repository has no checked-in Supabase schema or RLS definitions. Do not assume support for new content types or category slugs without inspecting the connected database.
- A production build passed after these changes; the pre-existing `profile.css` bundle budget warning remains. `npm test -- --watch=false` currently fails because `catalogo-dinamico.spec.ts` is excluded by `tsconfig.app.json` while the test builder attempts to compile it.
- Content detail pages now present information, reviews, lists, and community discovery in a responsive two-column layout without tabs. The community detail loads public clubs and related catalog entries automatically.
- The latest detail layout places review writing and community reviews in the main column, with lists followed by category-specific information in the side column. On mobile, the reviews precede lists and information.
- The TMDB detail page currently has no data query for comments, related posts, TMDB recommendations, or public collections containing a title. Do not claim or add those as existing behaviors without confirming the data/API support.

## 14. Community catalog editing status (2026-12-24)

- The creator editing flow uses `community_catalog_items.created_by`; the existing INSERT policy verifies `auth.uid() = created_by` and the existing UPDATE policy applies that predicate in both `USING` and `WITH CHECK`.
- The owner editor is available at `/ficha-comunidad/:id/editar`, checks ownership on load, and the service repeats the owner check before updating. RLS remains the authoritative boundary.
- Existing storage policies supplied for `community-posters` restrict INSERT, UPDATE, and DELETE to the authenticated user's first path segment. The editor uploads replacement files beneath that path and attempts to remove the previous owned object after the row update succeeds.
- `supabase/migrations/20261224000000_community_catalog_items_updated_at.sql` adds the nullable `updated_at` column if needed and installs a before-update timestamp trigger. It has not been applied to Supabase.
- Old rows without `created_by` remain read-only in the editor. No owner backfill or admin override was added.
- Unknown existing content types are edited through the generic `other` form while preserving their original `content_type` and `category_slug` unless the user selects a supported replacement category.
- Production build passed. `npm test -- --watch=false` remains blocked because `catalogo-dinamico.spec.ts` is excluded from the TypeScript program. No live two-user/RLS/Storage integration test was run.

## 15. Global breadcrumbs and navigation review (2026-12-24)

- The shared `Breadcrumbs` component is rendered in `MainLayout` and gets its shared category labels/routes from `BreadcrumbsService`.
- Content, community, profile, create/edit and selected-list pages publish dynamic titles. Navigation state can supply a real parent route when opening content from Explore search, a catalogue, a list, favorites, a profile or Home; direct route loads use route-based fallbacks.
- The selected list ID is represented in `/listas?listId=...`, so breadcrumb navigation back to a list can restore the selected list. Anchor scrolling is enabled for Explore section links.
- Replaced the old back links in TMDB content, community content, community detail and list detail with global breadcrumbs. Form cancellation remains a form action.
- The sidebar's old `/comunidad` destination did not exist; its community entry now links to the existing Explore communities section. Explore's self-links now target their in-page sections.
- There are no separate list-detail, post-detail, profile-edit or profile-subsection routes in the current route table; profile editing and sections are in-page UI states. Do not invent route paths for them.
- Production build passed with the existing `profile.css` budget warning. `npm test -- --watch=false` fails because `catalogo-dinamico.spec.ts` is not included in the TypeScript compilation. No authenticated end-to-end/mobile browser session was available for live navigation checks.

## 16. Catalog detail and IcoMoon review (2026-12-24)

- Non-movie community catalog entries share the `FichaComunidad` detail route/template; movies and series keep their TMDB-specific `ContenidoDetalle` route/template. Category catalog pages use the shared dynamic catalogue for books, music, skincare, fashion, travel and other items, while movies/series retain their TMDB catalogue.
- Category icon names now come from the checked BangtanIcons class map, and `CommunityIconClass` restricts the form catalogue icons to known classes. The global stylesheet imports `src/assets/bangtan-icons/style.css`; the referenced WOFF and TTF files exist beside that stylesheet and are resolved through its relative `@font-face` URLs.
- The dynamic catalogue now gets its category icon through the same category model rather than maintaining a second icon map. Removed obsolete tab and previous grid-wrapper CSS left behind by the earlier detail redesign.
- Replaced unsupported or Unicode decorative glyphs in category, review, favorite, view-switch and discovery UI with existing `bo-*` classes. A source scan found every used `bo-*` class in `BangtanIcons.css`; no manually assigned private-use glyph codes remain in app CSS.
- Community detail backdrops render as a separate blurred image layer under a dark gradient, with a Byeolbox gradient fallback when no poster exists. TMDB and community favorite buttons use `bo-heart`; active favorite styling and data flow are unchanged.
- Added category detail form fields for music album/release date/duration, skincare ingredients/features, fashion materials/sizes and travel category. They continue to persist in the existing `details` JSON object; no table, service or Supabase schema change was made. Form fields with `textarea` type now render as textareas.

## 17. Responsive list controls and tablet navigation (2026-12-24)

- The “Mis listas” card in both shared detail templates now groups each selector/input with its action button in a two-column grid. The select/input expands and the button keeps its content width; a named container query stacks them when the card's inner width is 265px or less.
- At widths up to 1050px the main sidebar now opens as an overlay drawer, giving tablet layouts the full page width. Desktop keeps the fixed sidebar; the existing mobile drawer behavior remains in place. The drawer remains controlled by the existing `menuOpen` state and overlay.
- Angular strict compilation (`npx ngc -p tsconfig.app.json --noEmit`) passed. The full Angular build could not resolve app styles or `src/main.ts` because the Angular compiler reports “Access is denied” while reading the project directory. Browser screenshots and live checks at the requested viewport sizes therefore remain unverified.
- `npx tsc --noEmit -p tsconfig.app.json` and `npx ngc -p tsconfig.app.json --noEmit` passed. Angular build remains blocked because its plugin reports access denied while resolving project-root files such as `src/main.ts` and multiple existing stylesheets. `npm test -- --watch=false` remains blocked because `catalogo-dinamico.spec.ts` is excluded by `tsconfig.app.json`. Runtime browser/Storage checks were not available.

## 18. Shared content-detail frame and compact headers (2026-12-25)

- Movies/series and community catalog details now use `ContentDetailLayout` for the shared visual frame. It projects category-owned hero, opinion, community review, information, list and related sections while preserving the separate TMDB and Supabase data/services.
- The shared frame orders opinions and reviews in the primary column, then information, lists and related material in the secondary column. Full synopsis text now appears once in Information; the hero keeps its two-line summary. Detail hero posters and vertical space are reduced for laptop-height viewports.
- TMDB requests now include `language: 'es-ES'`; known status labels and country/language codes also get Spanish client-side labels. Category content type slugs have Spanish display labels.
- Both detail routes received dark-theme colors for panels, facts and form controls. Angular template/TypeScript compilation and PostCSS parsing passed. `npm run build` remains blocked by the Angular plugin's project-directory “Access is denied” errors. Browser automation couldn't select the local Chrome window, so the requested viewport screenshots, console and social-flow checks remain unverified.

## 19. Global search results page (2026-12-25)

- Enter and the search icon in `MainLayout` now navigate to `/buscar?q=...`; the query is retained in the URL, and a category filter is retained as `category=...`. Clearing the global search on that route removes the query.
- The lazy-loaded `BusquedaResultados` page searches TMDB movies/series through the existing `TmdbService` and community content through `CommunityCatalogService`. Community search compares normalized title, original title, overview, genres and detail values (including artist, author and brand fields), so matching ignores case and diacritics. It uses the existing per-category catalog list cache and its current 60-row category window.
- Available result categories are derived from actual matches. Cards link to the existing TMDB or community detail routes; no new Supabase tables or columns were introduced. The global dropdown also shows matching community catalog items.
- The repository only calls the remote `super-task` edge function and does not contain its implementation or a TMDB collection/keyword relationship endpoint. Search therefore returns real TMDB title-search matches and community metadata matches; broader franchise expansion such as adding every Marvel Universe title from collection relations is not verified or implemented here.
- Angular strict compilation and PostCSS parsing passed. `npm run build` remains blocked by Angular plugin “Access is denied” errors resolving project files; no live TMDB/Supabase or browser interaction tests were available.
## 20. Stabilization: community navigation, identity and profile counts (2026-12-30)

- `/comunidad` now loads the existing Explore component in community-only mode, with the public clubs list and links to `/comunidades/:id`. The sidebar, Explore tab and community calls to action use the stable route; community detail breadcrumbs return to `/comunidad`. Public browsing remains available while join/create actions retain their authenticated service checks and RLS remains authoritative.
- The community list no longer truncates to four cards. Community query failures now appear as a visible error in Explore.
- `SupabaseService.getCurrentUser()` resolves the restored session through `auth.getSession()`, caches the result, and propagates auth-resolution failures instead of treating them as signed-out. Home and Profile keep their existing login behavior for an actual missing session; errors remain page errors.
- The Home greeting and current-user avatar now come from the `profiles` row addressed by the Supabase user ID. Sidebar and Profile use that same profile data; current-user avatar fallbacks use the shared `bo-user` glyph, and profile updates notify the persistent sidebar to refresh its identity.
- Profile lists count all rows visible to the profile owner under RLS. Review and favorite counts deduplicate by `content_source`, `content_type`, and `content_id`; profile statistics represent loading, available, empty, and error states.
- The wildcard route opens the Byeolbox 404 page with Home and browser-back actions. A unit-test tsconfig now includes specs separately from the app build. The existing catalog spec helper and async waits were corrected so the current suite runs.
- `npm test -- --watch=false` passed (2 files, 5 tests). `tsc` and `ngc` passed. Production build still fails before compilation because the Angular plugin receives `Access is denied` while reading project files. Live signed-in/signed-out browser and Supabase count checks have not been performed.

## 21. Desktop header, sidebar footer and bottom-nav repair (2026-12-31)

- The desktop hamburger is intentionally hidden (`@media (min-width:1025px){ .menu-toggle{display:none!important} }`): `alternarMenu()` only drives the ≤1024 drawer (`menuOpen`); there is no desktop collapse/expand state, so the button was a dead control on wide screens. It remains the drawer trigger on tablet/mobile, with `aria-expanded`/`aria-controls` and an explicit in-drawer `.sidebar-close` X button (the topbar toggle is covered by the open drawer/overlay and is not clickable in that state).
- Header grid fix: `.topbar` columns are now `minmax(0,1fr) minmax(0,min(620px,38vw)) minmax(auto,1fr)`. The old `minmax(280px,620px)` center plus a `minmax(0,1fr)` actions track let the search stay at 620px while the actions shrank below content, overlapping the bell/avatar around 1025–1240px. Search is fluid 390–620px, stays centered, and actions never overlap.
- Sidebar footer order is theme switch → logout → hairline → slogan only; the duplicate `<strong>Byeolbox</strong>` wordmark and the nonexistent `bo-log-out` icon were removed. The nav is the only scroll region (`flex:1 1 auto; min-height:0; overflow-y:auto; overscroll-behavior:contain`); `.sidebar-bottom` is `flex:0 0 auto`, so theme/logout/slogan stay visible at short heights (verified to 625–650px). WebKit scrollbar buttons are hidden.
- Bottom-nav bug fixed: the five `<a>` in `bottom-nav.html` were missing the static `bottom-nav-item` class (committed in `d37ee2c`), so the component CSS never applied and links rendered as stacked blue anchors. The `<ul>` is now a row; the real flex items are the `<li>` (`flex:1 1 0`), and the `<a>` fills them (`width:100%`).
- The bottom-nav dark overrides must use `:host-context(.app-shell.dark-theme) ...`, not `.app-shell.dark-theme ...` inside `bottom-nav.css`: Angular emulated encapsulation adds the child scope attribute to the `.app-shell` ancestor too, so the plain descendant selector never matches (`.app-shell` is owned by MainLayout). The active pill uses a deep purple gradient with white text in light and a lavender gradient (`#E7D5EA→#C9A9D6`) with `#3B1E4A` ink in dark for WCAG contrast.
- Added `ariaCurrentWhenActive="page"` to router links and explicit `[attr.aria-current]` for the custom `isExploreNavActive`/`isCommunityNavActive`/`isCategoryActive` states; the account link has a dynamic `aria-label`.
- Verification via headless Chrome + CDP against `ng serve` (127.0.0.1:4200): 13/13 interaction checks (theme class+localStorage+thumb, notifications open/Escape, global search dropdown with real TMDB results + clear, drawer open/overlay/X/Escape, short-height nav scroll with `window.scrollY=0`, no horizontal overflow) and viewports 1920×959/650, 1366×625, 1280×800, 1241, 1100×700, 1025, 1024, 768 and 390. `ngc -p tsconfig.app.json --noEmit` = 0 errors; `npm test -- --watch=false` = 3 files/7 tests passed; `npm run build` now completes (only CSS budget warnings: main-layout 34.39kB, profile 38.03kB, home 30.80kB).
- Not verified: real authenticated logout click (CDP profile is a guest, so the logout button is correctly disabled); Safari/Firefox and real iOS safe-area; drawer focus-trap/background-scroll lock (QA recommendation, not implemented). Explore page cards and its H1 still have weak/dark-inconsistent styling under `.dark-theme` — a page-level issue outside the header/sidebar/bottom-nav scope. The duplicated dead `.bottom-nav*` block inside `main-layout.css` is encapsulated and does not apply, but is desynchronized and should be deleted in a later cleanup.

## 22. Master plan Fase 1: tema global y activación de dark selectors (2026-12-31, en progreso)

- El trabajo de layout/header/sidebar quedó confirmado por el usuario/otra sesión en el commit `b75426f "responsive y mas"` (el árbol quedó limpio; el agente no ejecutó commits).
- Causa raíz del dark roto en páginas hijas: con ViewEncapsulation.Emulated (todos los componentes, no hay `ViewEncapsulation` explícita), Angular reescribe `.app-shell.dark-theme .x` añadiendo el atributo `_ngcontent-*` del componente TAMBIÉN al compuesto `.app-shell.dark-theme`; como `.app-shell` pertenece a MainLayout y no al hijo, el selector no casa. Los componentes nuevos (busqueda-resultados, contenido-detalle, ficha-comunidad parcial) ya usan `:host-context(.app-shell.dark-theme)` y sí funcionan.
- Codemod aplicado (solo CSS, 105 ocurrencias) en `home.css` (76), `profile.css` (9), `breadcrumbs.css` (5), `catalogo-dinamico.css` (1) y `ficha-comunidad.css` (1): `.app-shell.dark-theme …` → `:host-context(.app-shell.dark-theme) …`. Excluidos `main-layout.css` (dueño de `.app-shell`; ahí el selector plano sí funciona), `main-layout_fixed.css` (copia muerta sin referencias) y `src/app/shared/ficha-shared.css` (huérfano, sin ninguna referencia; se revirtió su cambio).
- Añadido bloque dark completo a `explorar.css` con `:host-context` (superficies `#3D2244/#351C3B/#3A1E3E/#2A1033`, texto `#F7F2F9/#E4D8E9/#B6A6C0`, bordes `rgba(255,255,255,.09-.12)`), incluyendo buscador interno, tabs, tarjetas, chips, rail, invitaciones, estados y modal. Verificado con CDP en 1440×900 y 390×844.
- Auditoría CDP de superficies (tema claro/oscuro) en rutas públicas: el fondo de shell cambia bien (`#F7F2F9` → `#2A1033`); `/buscar` ya oscurece paneles (`rgb(86,62,96)`) y H1 claro; Explore quedó corregido; PELÍCULAS-SERIES y CATÁLOGO-DINÁMICO/LIBROS siguen con H1 oscuro y tarjetas blancas en dark (sus CSS casi no tienen reglas dark; catálogo solo tenía 1). Faltan bloques dark propios para peliculas-series, catalogo-dinamico, favoritos y listas, y auditoría light página a página.
- Péndiente Fase 1.5: las 4 pestañas de Home (Para ti/Siguiendo/Amigos/Comunidades) y su filtrado real; Home/Profile/Favoritos/Listas requieren sesión para verificación visual (el perfil CDP es invitado y redirige `/home`,`/profile` a login). Build verde y `npm test` 3/7 tras el lote de layout; el codemod CSS y Explore compilan en `npm run build` (solo avisos de presupuesto CSS; home.css subió a 31.93 kB).

## 23. Master plan Fase 1 completada: temas, navegación y pestañas (2027-01-01)

- **1.1/1.2 Temas**: bloques dark con `:host-context(.app-shell.dark-theme)` añadidos a peliculas-series (56 reglas), catalogo-dinamico (45), favoritos (21), listas (44), comunidad-detalle (66), identity-header (6, elimina el agujero blanco `.identity-card` en perfil/comunidad), anadir-ficha (46), ficha-duplicate-modals (18), gaps de busqueda-resultados (+5) y contenido-detalle (+6). `styles.css` global: bloque dark tokenizado (alias locales `--bb-dark-*` con color computado idéntico) + dark para `.bb-add-catalog-link`. `not-found` perdió `prefers-color-scheme` (sigue al SO) y ahora es luz consistente (ruta fuera de `.app-shell`, sin posibilidad de `:host-context`). Pasada de contraste light: grises 2.5–4:1 → ≥4.5:1 en comunidad-detalle/anadir-ficha/contenido-detalle. Todos los selectores dark verificados por grep contra sus templates; cero selectores planos en CSS de componentes.
- **1.3 Bottom-nav**: safe-area reparado (`@media (bottom: env(...))` era una media feature inexistente → `@supports (padding-bottom: env(safe-area-inset-bottom))`); `--bb-bottom-nav-height` definido en `main-layout.css` (`calc(64px+env())`, override 56px tablet ≤359px) y la altura fija duplicada eliminada de bottom-nav.css; `.page-content` reserva la variable (92px medido en 390px); borrados el bloque muerto `.bottom-nav*` de main-layout.css (~186 líneas), `.bottom-nav-z` y el `router.navigate` duplicado (`onNavItemClick()` sin argumento, 5 call sites); radio 18px 18px 0 0 en la barra.
- **1.4 Sidebar**: fallback de los 7 universos cuando `myCategories` está vacío o falla la carga (lista estática canónica → `getCategoryRoute/getCategoryIcon/isCategoryActive` reutilizados), estados cargando/vacío/error con `interestsError` + `retryInterests()`, estilos `.nav-message-error/.nav-retry` con variantes dark. «TU ESPACIO» y footer siguen visibles (nav scrolla).
- **1.5 Feed**: `FeedTab = 'forYou'|'following'|'friends'|'communities'` (eliminados `discover`/`mine`); `following` incluye mutuos, `friends` = intersección, `forYou` = públicos no seguidos + propio; pestaña «Comunidades» con query real `club_members`+`clubs.created_by` → `club_posts` → `profiles` (columnas verificadas en clubs.service.ts; likes/comentarios ocultos en posts de club vía `!post.isClubPost`); `posts=[]` al cargar (nunca se ve el feed de la pestaña anterior); caché de `getFollowData` (1 query por sesión en vez de 2 por carga); `createPost` va a `forYou` (ya no existe pestaña oculta `mine`); strip de pestañas en fila única con etiquetas visibles ≤360px (grid `repeat(4,minmax(0,1fr))`, sin scroll horizontal).
- **Correcciones post-QA**: hovers dark de `.bb-feed-tabs button` y `.bb-post-actions button` (antes fondo casi blanco con texto claro, reglas oscuras vivían muertas en main-layout.css por encapsulación) añadidos en home.css; mensaje de éxito de `sharePost` separado a `statusMessage`+`.bb-feed-status` (`role="status"`, verde) en vez de banner de error; bloque muerto «COMPONENTES ESPECÍFICOS POR PÁGINA» de main-layout.css (1264–1679, 35 clases ninguna en su template) eliminado (−607 líneas, main-layout.css ya no excede presupuesto).
- **Verificación**: `tsc`=0, `ngc`=0, `npm test`=3 archivos/7 tests, `npm run build`=0 (solo warnings presupuesto home 32.13kB y profile 38.16kB). CDP headless Chrome sobre `ng serve`: 42 comprobaciones → 38 PASS; los 4 FAIL son `/` y `/no-existe-xyz` evaluados contra `.app-shell` inexistente (login/404 viven fuera del shell por diseño: 404 luz-only documentado, login siempre luz). Verificado en navegador: fondo shell claro `#F7F2F9`/oscuro `#2A1033` y H1 legible en 9 rutas × 2 temas; bottom-nav 390×844 (5 items con etiquetas, fila única, `position:fixed` en el borde inferior, radio 18px, dark `rgb(73,48,82)` con píldora lavanda, reserva 92px, overflow-x 0); sidebar 1024/1366/1920 (7 universos, TU ESPACIO completo, tema+logout, footer visible, nav con `overflow-y:auto`, overflow-x 0).
- **No verificado (falta sesión auténtica o dispositivo real)**: pestañas del feed renderizadas (invitado → redirect login), estados de la sidebar con intereses seleccionados (solo se probó el fallback de invitado), clic de logout real, safe-area iOS/Android real (solo `@supports`+env() estándar, sin emulador de inset), hover con puntero físico, `/profile` y `/favoritos` autenticados, modales de duplicado y `/peliculas-series/anadir` completos en dark (solo H1/fondo/sin tarjetas claras), Safari/Firefox.