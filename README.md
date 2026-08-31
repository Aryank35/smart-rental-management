# TenantFlow

A modern, mobile-first property management SaaS for tenants and property owners.

TenantFlow is a **full-stack** app: a React frontend (this folder) and a Node/Express +
MongoDB API (in [`server/`](server)).

## Tech Stack

**Frontend**
- **React 18** + **TypeScript** + **Vite**
- **Tailwind CSS** (HSL CSS-variable theming, light/dark)
- **React Router** + **TanStack Query** (server state) + **Zustand** (client state)
- **Radix UI** + **class-variance-authority** (accessible components, shadcn-style)
- **React Hook Form** + **Zod**, **Recharts**, **Framer Motion**, **lucide-react**

**Backend** ([`server/`](server))
- **Node + Express** (TypeScript, ESM)
- **MongoDB** via **Mongoose**
- **JWT** auth + **bcrypt** password hashing, **Zod** request validation

## Getting Started

> **First time?** Follow the database setup guide: **[docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md)**.
> It walks you through MongoDB (Atlas or local), env config, seeding, and running both servers.
>
> **Deploying?** See **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** — frontend → Vercel, backend → Render,
> configured so local dev and production work from the same code (only env vars differ).

Quick version once MongoDB is configured (`server/.env` set):

```bash
# install (once)
npm install
cd server && npm install && cd ..

# seed demo data (once / to reset)
cd server && npm run seed && cd ..

# seed the commercial side — super admin, plans, pricing copy (safe to re-run)
cd server && npm run seed:platform && cd ..

# run — two terminals
cd server && npm run dev    # API  → http://localhost:4000
npm run dev                 # app  → http://localhost:5173
```

The app opens at `/login`. Sign in with the seeded demo accounts:

| Role   | Email                   | Password           | Lands on |
| ------ | ----------------------- | ------------------ | --------- |
| Tenant | `tenant@tenantflow.app` | `TenantFlow@2026`  | `/app` |
| Admin  | `admin@tenantflow.app`  | `TenantFlow@2026`  | `/admin` |
| Super admin | `owner@tenantflow.app` | `SuperAdmin@2026` | `/platform` |

`/` is the **public marketing site** — pricing, an interactive product tour and a savings
calculator, all editable from the super-admin console.

Landlord accounts are provisioned by the super admin from **Platform → Customers**; tenants are
created by their landlord from the Tenants page. Public self-registration is off by default and
switched on under **Platform → Settings → Signup mode**. Visit `/components` for the **design
system showcase**.

> **Selling the product?** See **[docs/PLATFORM_MANUAL.md](docs/PLATFORM_MANUAL.md)** — plans,
> deals, per-customer entitlements, invoicing and the storefront editor.

### Frontend-only scripts

```bash
npm run build      # typecheck + production build
npm run preview    # preview the production build
npm run typecheck  # type-check only
```

## Project Structure

```
src/                       # ── Frontend ──
├─ components/
│  ├─ ui/         # design system primitives (Button, Input, Modal, Table, …)
│  └─ layout/     # app shell (Sidebar, BottomNav, TopNavbar, layouts, Logo)
├─ config/        # navigation config (tenant + admin + platform)
├─ features/      # feature-based domains (auth/, tenant/, platform/, entitlements/)
├─ hooks/         # reusable hooks (use-toast)
├─ lib/           # api-client + utils (cn, formatCurrency, daysUntil, …)
├─ pages/         # route pages (landing/, auth/, tenant/, admin/, platform/)
├─ providers/     # React Query + theme providers
├─ stores/        # Zustand stores (auth, theme)
├─ router.tsx     # route definitions
└─ index.css      # Tailwind layers + theme tokens (HSL CSS variables)

server/                    # ── Backend (Express + MongoDB) ──
├─ src/
│  ├─ config/     # env loading, Mongo connection, product catalog
│  ├─ models/     # Mongoose schemas (User, Tenancy, Bill, Plan, Subscription, Deal, …)
│  ├─ middleware/ # JWT auth guard, plan/feature gates, error handler
│  ├─ controllers/# auth + tenant + admin + platform request handlers
│  ├─ services/   # billing engine, finance ledger, entitlement resolution
│  ├─ routes/     # /api/auth, /api/tenant, /api/admin, /api/platform, /api/public
│  ├─ validation/ # Zod request schemas
│  ├─ seed.ts     # demo data seeder (npm run seed)
│  ├─ seed-platform.ts  # plans + super admin + storefront copy (npm run seed:platform)
│  └─ index.ts    # server bootstrap
└─ .env.example   # copy to .env and fill in MONGODB_URI, JWT_SECRET
```

### API endpoints

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | – | Create account → `{ token, user }` |
| POST | `/api/auth/login` | – | Sign in (email or phone) → `{ token, user }` |
| POST | `/api/auth/forgot-password` | – | Request reset (always 200) |
| GET | `/api/auth/me` | ✓ | Current user + plan entitlements |
| GET | `/api/auth/entitlements` | ✓ | What this workspace's plan allows |
| GET | `/api/public/landing` | – | Marketing copy, public plans, live stats |
| POST | `/api/public/leads` | – | Website enquiry → a draft deal |
| * | `/api/platform/*` | super | Plans, customers, deals, invoices, storefront, audit |
| PUT | `/api/auth/profile` | ✓ | Complete/update profile |
| GET | `/api/tenant/dashboard` | ✓ | Dashboard payload |
| GET | `/api/tenant/rent` | ✓ | Rent details |
| GET | `/api/tenant/rent/history` | ✓ | Rent payment history |

## Theming

Colors are defined as HSL CSS variables in [src/index.css](src/index.css) and exposed to
Tailwind via [tailwind.config.js](tailwind.config.js). Dark mode is class-based (`.dark` on
`<html>`), persisted in `localStorage`, and applied before first paint to avoid flicker.
Primary brand color is **Indigo**.

## Roadmap

The build follows a 22-phase roadmap (tenant portal → admin portal → SaaS/monetization).

- ✅ **Phase 1 — Design System Foundation**: components, layouts, theme, dark mode, responsive shell
- ✅ **Phase 2 — Authentication**: login (email/phone), register, forgot-password, profile setup; RHF + Zod validation, mock auth, persisted session, role-based protected routes, user menu + sign-out
- ✅ **Phase 3 — Tenant Dashboard**: welcome card, quick actions, 5 summary cards, upcoming-payments / recent-notices / recent-payments widgets; typed tenant mock-data layer + React Query with loading/error/empty states
- ✅ **Phase 4 — Rent Management (tenant)**: outstanding-balance/pay panel, rent/deposit/penalty/due-date stats, paginated payment-history table with status badges, downloadable HTML receipts, Pay Rent modal (method + mock gateway)
- ✅ **Backend migration** — replaced the in-memory mock layer with a real **MongoDB + Express API** (JWT auth, bcrypt, Mongoose models, seeded demo data). See [docs/DATABASE_SETUP.md](docs/DATABASE_SETUP.md).
- ⬜ Phase 5+ — Utility bills, complaints, notices, documents, admin portal, analytics, SaaS features

Routes for all phases are scaffolded with placeholder pages so navigation works end-to-end today.
Phases 2–4 are now backed by MongoDB; later phases extend the same API + models.
