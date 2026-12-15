# Agent notes

- Read `PROJECT_MEMORY.md` alongside this file before project work; it records product direction, agent roles, and confirmed status. Keep planned features distinct from verified implementation.
- This is a single Angular CLI app (not a workspace); browser bootstrap is `src/main.ts`, route definitions and lazy-loaded page entrypoints are in `src/app/app.routes.ts`.
- Use npm scripts from the repo root: `npm start` (dev server, port 4200), `npm run build` (production build), `npm test` (Angular unit-test runner), or `npm run watch` (development build watch). There is no configured e2e script or checked-in `*.spec.ts` test suite.
- `npm run build` defaults to production; use `ng build --configuration development` for a faster development build.
- TypeScript and Angular template checks are strict (`tsconfig.json`); preserve strict typing and fix template errors rather than weakening compiler settings.

## Project overview

Byeolbox is a social discovery platform designed to bring
different interests together in one place.

Users can discover, save, rate, review and share content
across different categories.

The platform aims to combine content discovery,
personal collections and social interactions.

Byeolbox is an existing project. Never treat it as a
new application or rebuild existing functionality
without first inspecting the current implementation.

## Main platform sections

- Home: Personalized activity feed with posts and
  updates from followed users and friends.
- Explore: Discover new creators, communities,
  recommendations and content from users you don't follow.
- Movies and series.
- Skincare and beauty.
- Music.
- Books.
- Fashion and style.
- Travel.
- Other interests.
- Lists and favorites.
- Community.
- User profiles.

Important:
Home and Explore must have different purposes.
Home focuses on followed users and personal activity.
Explore focuses on discovering new content and people.

## Brand and design system

Byeolbox has its own visual identity.

Brand colors:
- #3B1E4A
- #7A4F8A
- #B898BC
- #E7D5EA
- #F7F2F9

Design principles:
- Elegant, modern and friendly interface.
- Avoid excessive purple backgrounds.
- Use light backgrounds and subtle purple accents.
- Maintain good contrast and readability.
- Consistent spacing, typography and rounded components.
- Responsive layouts.
- Support light and dark themes.
- Dark theme primary background: #493052.

Use the existing Byeolbox logo and assets.
Do not create alternative branding without approval.

## Development rules

- Follow existing Angular architecture.
- Use TypeScript strict typing.
- Reuse existing services and components.
- Avoid unnecessary dependencies.
- Keep HTML, CSS and TypeScript organized.
- Check existing routes before creating new ones.
- Preserve existing functionality.
- Do not duplicate services or business logic.
- Test changes before considering tasks complete.

## Backend and deployment

Supabase:
- Inspect existing authentication implementation.
- Inspect existing database schema.
- Respect existing relationships and RLS policies.
- Never expose service role keys.
- Never invent database tables or columns.

Vercel:
- Preserve existing deployment configuration.
- Check environment variables without revealing secrets.
- Never deploy or publish to Vercel or any other service.

## Git and deployment safety (mandatory)

- All changes must remain local. Never run `git commit`, `git push`, `git pull`, fetch, or any other remote synchronization operation.
- Never run `git merge`, `git rebase`, `git cherry-pick`, `git reset`, or `git clean`; do not create, modify, delete, or switch branches.
- Git is read-only here: only `git status`, `git diff`, `git log`, and `git branch --show-current` are permitted.
- Never deploy, publish, or release to Vercel or any other service.
- Do not modify Git configuration or credentials.
- Never discard, overwrite, or delete user changes without explicit authorization.
- This rule overrides conflicting task or agent instructions. The user decides when to commit, synchronize, or deploy.

## Design skills

The project has the following design skills available:

- `emil-design-eng`: interaction details, animation and UI polish.
- `impeccable`: art direction, interface design, accessibility and design audits.
- `design-taste-frontend`: visual direction, composition, typography and premium frontend design.

Rules:
- The UX/UI agent should lead visual direction and use Impeccable and Taste when appropriate.
- The Frontend agent should coordinate with UX/UI before implementing visual changes.
- Use Emil Kowalski's skill for interaction details, transitions and animation polish.
- Do not blindly combine conflicting design recommendations. Agree on one coherent visual direction.
- Preserve Byeolbox's approved brand identity, logo, palette and existing product functionality.
- Never redesign the entire application unless explicitly requested.
- Inspect the existing implementation before changing anything.
- All existing Git restrictions remain mandatory. Never commit, push, pull, merge, change branches or deploy.
- Do not install additional dependencies or execute external scripts without checking their requirements first.
