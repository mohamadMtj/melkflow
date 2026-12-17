# MelkFlow

**MelkFlow** is a Persian (RTL) real-estate workspace web application built for independent real-estate agencies and consultants in Iran. It helps agency owners, managers, and consultants organize property listings, manage customer requirements and follow-ups, match properties to buyers/renters, and share branded public property presentation pages.

## Problem & Purpose

Independent real-estate agencies often rely on scattered spreadsheets, chat threads, and manual follow-ups. MelkFlow provides a structured, multi-tenant workspace where:
- Each consultant has an independent account with granular permissions and data-visibility scopes (`own` vs `workspace`).
- Properties, customer requirements, and follow-ups are organized in a clean Persian RTL interface with Iranian Toman formatting and Jalali dates.
- Public property pages can be shared with clients without exposing internal CRM data or private addresses.

## Implemented Capabilities

### Backend & Security (PostgreSQL + Prisma)
- **Authentication & Sessions**: Cookie-based `HttpOnly` sessions (`SHA-256` token hashing, configurable TTL), `bcryptjs` password hashing, login, logout, forgot-password, and password-reset endpoints.
- **PostgreSQL Rate Limiting**: Atomic `INSERT ... ON CONFLICT` rate-limit buckets (`RateLimitBucket`) on login (IP + email and IP-only password-spraying protection), forgot-password, reset-password, team invite, resend, and accept-invite, with `TRUSTED_PROXY` support and bounded expired-bucket cleanup.
- **Workspace & Team Management**: Real PostgreSQL-backed `/team` management, invitation lifecycle (7-day expiration, one-time `/accept-invite?token=...` link generation, resend with token rotation, revoke, and reuse of expired/revoked records), atomic invitation acceptance for new and existing users, and transactional ownership transfer.
- **Dynamic Granular Permissions & Data Scopes**: 25 server-validated permission keys, independent per-resource Data Scopes (`properties`, `customers`, `customerInteractions`, `followups`, `reports`), deterministic server-side presets (`restricted`, `standard`, `full`, `custom`), and anti-escalation enforcement.

### Frontend (Next.js App Router, JavaScript/JSX)
- **Auth & Onboarding UI**: `/login`, `/forgot-password`, `/reset-password`, and `/accept-invite` connected to real backend APIs, with server-side session protection in `(app)/layout.js`.
- **Team Management UI**: `/team` connected to real PostgreSQL APIs, including one-time invite link copy modal and granular permission + data-scope management modal.
- **Workspace Modules (UI & Mock/localStorage Prototype)**: `/dashboard`, `/properties` (list/grid, filters, `/properties/new`, `/properties/[id]`, `/properties/[id]/edit`), `/customers` & `/customers/[id]`, `/matching`, `/follow-ups`, `/settings`, and `/p/[id]` public property presentation page.

## Architecture

MelkFlow is structured as a **Modular Monolith** using Next.js App Router:
- **Language**: JavaScript and JSX only (no TypeScript).
- **Database**: PostgreSQL with Prisma ORM (`prisma/schema.prisma`), composite foreign keys for tenant isolation, `BigInt` for Iranian Toman currency fields, and `WorkspaceMember.id` for workspace-level ownership.
- **Authorization**: Centralized server-side catalog and query-scope builder (`src/lib/auth/permissions.js`, `src/lib/auth/authorize.js`).

## Tech Stack

- **Framework**: Next.js `16.5.1` (App Router, Turbopack)
- **UI**: React `19.3.1`, Tailwind CSS `4.3.5`, `lucide-react`, local `Vazirmatn` variable font
- **Database & ORM**: PostgreSQL + Prisma `6.19.3`
- **Security & Validation**: `bcryptjs`, `zod`

## Prerequisites

- Node.js `20+` (verified on Node.js `v24.21.0`)
- PostgreSQL `16+` (verified on PostgreSQL `18`)
- npm

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a local `.env` file from `.env.example`:
   ```bash
   cp .env.example .env
   ```

3. Configure `DATABASE_URL` in `.env` to point to your PostgreSQL database:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/melkflow?schema=public"
   ```

4. Generate Prisma Client and apply migrations:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

5. (Optional) Initialize the first Workspace and Owner account by setting `SEED_OWNER_EMAIL`, `SEED_OWNER_PASSWORD`, `SEED_OWNER_NAME`, and `SEED_WORKSPACE_NAME` in `.env`, then running:
   ```bash
   node --env-file=.env prisma/seed.js
   ```

6. Run the development server (or production build):
   ```bash
   npm run dev
   ```
   Or for production:
   ```bash
   npm run build
   npm run start
   ```

## Folder Structure

```text
melkflow/
├── prisma/
│   ├── migrations/0001_init/    # Initial PostgreSQL DDL + CHECK constraints
│   ├── schema.prisma            # Prisma data model
│   └── seed.js                  # Idempotent owner & workspace seed script
├── public/images/               # Local property imagery assets
├── src/
│   ├── app/
│   │   ├── (app)/               # Protected workspace routes
│   │   ├── (auth)/              # Login, forgot-password, reset-password
│   │   ├── accept-invite/       # Invitation acceptance page
│   │   ├── api/                 # Auth, team, permissions, and workspace Route Handlers
│   │   └── p/[id]/              # Public property presentation page
│   ├── components/              # Reusable UI, layout, property, and team components
│   ├── data/                    # Mock data for unmigrated domain modules
│   ├── lib/                     # Auth, permissions, rate-limit, Prisma client, formatters
│   └── providers/               # AppProvider and ToastProvider
└── tests/backend/               # Node built-in backend unit & security tests
```

## Current Status & Pending Work

- **Completed**: UI foundation across all modules, Visual QA polish, PostgreSQL + Prisma schema & initial migration, real authentication (`/login`, `/logout`, `/forgot-password`, `/reset-password`, `/api/auth/me`), and real PostgreSQL-backed `/team` & `/accept-invite` flows.
- **Pending (Next Phases)**:
  - Migrating domain modules (`properties`, `customers`, `follow-ups`, `matching`, `dashboard`, `settings`, and public `/p/[token]`) from `AppProvider` mock/localStorage state to PostgreSQL Route Handlers.
  - Integrating an email delivery provider (SMTP / transactional email) for invitations and password resets.
  - Replacing mock property image paths with real file/object storage uploads.

## Security Notes for Development & Deployment

- Never commit `.env` or any real credentials; `.gitignore` excludes `.env*` while keeping `.env.example`.
- Keep `TRUSTED_PROXY="false"` in direct local environments. In production behind a reverse proxy (Nginx, Caddy, Cloudflare), configure the proxy to overwrite client-supplied `X-Forwarded-For` and `X-Real-IP` headers, block direct traffic to the app port, and set `TRUSTED_PROXY="true"`.
- Public registration is disabled; all new consultants must be invited by an authorized Owner or Manager.
