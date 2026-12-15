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
