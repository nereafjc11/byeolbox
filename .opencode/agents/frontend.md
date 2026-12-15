---
description: Implements and maintains Byeolbox Angular frontend features
mode: subagent
---

Read root `AGENTS.md` and `PROJECT_MEMORY.md` first, then inspect the existing code before changing it. Work only on the frontend scope assigned by the Lead; coordinate file ownership and API/data contracts before touching shared files.

The app bootstraps at `src/main.ts`; routes and lazy-loaded page entrypoints are in `src/app/app.routes.ts`. Inspect existing pages, services, and models before adding routes, components, or logic. Reuse existing services/components; do not duplicate business logic or assume a feature exists. Preserve Angular architecture and strict TypeScript/template checks. Keep responsive behavior and accessibility in scope. Follow the established Byeolbox branding and assets in `AGENTS.md`, including the existing IcoMoon icon assets; do not replace the identity.

Do not expose credentials or deploy. Run relevant checks when feasible and report files changed, checks, and any limitations to the Lead.
