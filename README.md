# SaHARA MVP 2.0 — Sabah Hiring & Alignment for Ready Academics

**Tagline:** Local Talent. Real Opportunities. Stronger Sabah.  
**Team:** KiNaTECH — Group 4 (Universiti Malaysia Sabah · KT34302 Technopreneurship)

SaHARA is an institutional **STEM and TVET Graduate Talent Management & Referral System** designed for university and private college career centres across Sabah. It complements existing recruitment portals (JobStreet, MYFutureJobs, SabahJobs, Hiredly, MOHE SKPG/GREaT, MyNext) by consolidating graduate records, tracking employment and gig-work status, managing institutional company vetting, and coordinating direct referrals.

---

## 1. Core Portals & Capabilities

- **Public Landing Page & Role Selection**: Plain-language overview, English / Bahasa Melayu switcher, privacy assurance (zero MyKad/IC uploads), FAQ, and isolated one-click Interactive Demo access.
- **Graduate Portal**: Guided 5-step registration wizard, interactive Getting Started checklist, skill tags with discipline examples, live Employment & Gig-Work Status tracking, visual Referral Timeline inbox, and print/PDF Reusable Résumé.
- **Career Centre Administrator Portal**: Real-time institutional overview, searchable & filterable STEM/TVET Graduate Database with 5-tab profile drawer, Verified Companies & Letter of Intent (LOI) workflow, guided 5-step Direct Graduate Referral flow, Employer Requests inbox, and deduplicated formula-safe CSV export.
- **Industry Employer Portal**: Authorised incoming referrals intake with live recruitment status updates, Request Graduate Talent (early hiring requests), visibly labeled Phase 2 Preview with PDPA contact masking, and read-only company verification status.

---

## 2. Running Locally

Requirements: **Node.js 20+**

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Copy .env.example to .env
cp .env.example .env

# 3. Start the full-stack development server on http://localhost:3000
npm run dev
```

Run automated logic tests:

```bash
npm test
```

Build for production:

```bash
npm run build
NODE_ENV=production npm start
```

---

## 3. Storage Modes & Environment Variables

| Variable | Required? | Purpose |
| :--- | :--- | :--- |
| `JWT_SECRET` | **Required in production** (32+ random characters) | Signs `HttpOnly` / Bearer session tokens. In local development, an ephemeral in-memory secret is generated if unset. |
| `SUPABASE_URL` | Optional | Your Supabase project URL for persistent PostgreSQL storage. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Server-side Supabase service role key (never expose to browser). |
| `PORT` | Optional (defaults to `3000`) | HTTP port for the Express server. |

- **Instant Demo Mode** (when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are left blank): Runs on isolated in-memory fictional sample data. Clearly displays `"Demo Mode — Sample Data Only"`. Do not use Instant Demo Mode for collecting real participant data.
- **Persistent Supabase PostgreSQL Mode**: Run `database/schema.sql` (or `database/migration_2_0.sql` if upgrading an existing SaHARA 1.0 database) in Supabase SQL Editor, then set `JWT_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in your hosting environment. When Supabase is configured, one-click demo access is automatically disabled to protect real records, and database connection errors are surfaced cleanly rather than silently falling back to demo data.
