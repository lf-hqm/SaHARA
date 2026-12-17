# SaHARA MVP — Sabah Hiring & Alignment for Ready Academics

**Course:** KT34302 Technopreneurship (Semester 1 2026/2027) — Faculty of Computing & Informatics, Universiti Malaysia Sabah (UMS)  
**Team:** Group 4 — **KiNaTECH** (Hadifah Zahwa, Ana Amyzah, Prudence Mansiw, Puteri Dalilah)

SaHARA is a full-stack **STEM & TVET Graduate Talent Management and Referral System** built for **Vercel** with a REST API backend, security controls, and dual-mode database support (zero-config Instant Demo Mode + persistent **Supabase PostgreSQL**).

---

## 1. Three Role-Based Interfaces

1. **STEM & TVET Graduate Portal (`graduate` role)**
   - Guided reusable profile builder with live completion progress bar (`0%–100%`) and **zero MyKad/IC uploads** (PDPA 2010 Privacy-by-Design).
   - **1-Click Live Employment & Gig-Work Status Tracking** (explicitly recognises freelancing/gig work to solve SKPG blind spots).
   - Auto-formatted **Reusable Resume View & Print/Save PDF**.
   - Incoming UMS CEDeC Referrals inbox showing LOI-verified partner badges.
2. **Career Centre Admin Portal — UMS CEDeC (`cedec_admin` role)**
   - Live employability KPIs + multi-year cohort breakdown (2024–2027) + qualification breakdown (Degree, TVET Diploma, SKM).
   - Searchable, filterable **Campus-Owned STEM Talent Database** (zero Excel duplicates / lost WhatsApp files).
   - **Verified Company & LOI Registry**: strictly blocks referrals to any unverified employer until background & LOI vetting is approved.
   - Traceable **Direct Graduate Referral Log** + Early Employer Workforce Demand inbox + **1-Click Deduplicated CSV Export** for MOHE/management reporting.
3. **Verified Employer / Industry Partner Portal (`employer` role — e.g., Kibing Solar Sabah)**
   - Incoming CEDeC Referral intake with live hiring status sync.
   - **Early Workforce Demand Request** form (eliminates off-cycle "need candidates next week" bottlenecks).
   - **Phase 2 B2B Preview**: Pre-screening match filters (expected monthly salary, experience, languages) with PDPA contact masking until CEDeC formally refers the candidate.

---

## 2. Demo Credentials (Ready Immediately)

| Role | Email | Password |
| :--- | :--- | :--- |
| **STEM Graduate** | `aisyah.stem@gmail.com` | `Sahara2026!` |
| **UMS CEDeC Admin** | `admin.cedec@ums.edu.my` | `Cedec2026!` |
| **Verified Employer (Kibing Solar)** | `hr@kibingsolar.my` | `Kibing2026!` |

External testers (UMS STEM graduates) can also click **Free Graduate Sign Up** to create their own account with their personal email.

---

## 3. Run Locally on Windows (VS Code / PowerShell)

Requirements: **Node.js 18+** (no `npm install` needed — zero third-party packages!).

```powershell
# 1. Unzip and open the folder in VS Code
cd sahara-mvp

# 2. Start local server (uses the exact same /api handlers as Vercel)
node server.js
```

Open **http://localhost:3000** in your browser.

---

## 4. Deploy Live to Vercel (2 Minutes)

1. Create a new repository on **GitHub** (e.g., `sahara-mvp`) and push this folder:
   ```powershell
   git init
   git add .
   git commit -m "Initial SaHARA MVP"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/sahara-mvp.git
   git push -u origin main
   ```
2. Go to **[vercel.com](https://vercel.com)** -> **Add New Project** -> Import your `sahara-mvp` GitHub repo -> click **Deploy** (leave Framework Preset as `Other` and Build Command empty).
3. Your live Vercel URL works immediately in **Instant Demo Mode**!

---

## 5. Connect Persistent Cloud Database (Supabase PostgreSQL — Free Tier)

Before running **Task 3 User Testing** with external STEM graduates and Dr. Thara so all real test profiles and referrals persist permanently across sessions:

1. Create a free project at **[supabase.com](https://supabase.com)**.
2. Open **SQL Editor** -> paste and run **`database/schema.sql`**.
3. Open a new SQL query -> paste and run **`database/seed.sql`**.
4. Go to **Project Settings -> API** and copy:
   - `Project URL` -> set as `SUPABASE_URL`
   - `service_role` secret key -> set as `SUPABASE_SERVICE_ROLE_KEY`
5. In **Vercel Dashboard -> Your Project -> Settings -> Environment Variables**, add:
   - `JWT_SECRET` = any random 32+ character string
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase `service_role` key
6. Click **Redeploy** in Vercel. The top bar pill will automatically switch to **`Supabase PostgreSQL Connected`**!

---

## 6. REST API Endpoints & Security Architecture

| Method | Endpoint | Access Control | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check & active DB mode |
| `POST` | `/api/auth/register` | Public | Graduate sign-up (requires PDPA consent, rejects MyKad fields) |
| `POST` | `/api/auth/login` | Public | `scrypt` password verify + signed `HttpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Authenticated | Clears session cookie |
| `GET` | `/api/auth/me` | Public/Auth | Current user session + profile/company |
| `GET` | `/api/graduates` | RBAC | Own profile (Graduate), full filtered DB (CEDeC), PDPA-masked preview (Employer) |
| `POST` | `/api/graduates` | Graduate / CEDeC | Create/upsert graduate profile with completion score |
| `PUT` / `PATCH` | `/api/graduates/:id` | Owner / CEDeC | Full profile update (`PUT`) or 1-click employment status (`PATCH`) |
| `GET` / `POST` / `PATCH` | `/api/companies` | RBAC | Verified Company & LOI Registry (CEDeC-only `PATCH` to verify/revoke LOI) |
| `GET` / `POST` / `PATCH` | `/api/referrals` | RBAC | Traceable referral log (`POST` strictly blocks unverified companies) |
| `GET` / `POST` | `/api/demands` | CEDeC / Employer | Early employer workforce demand submissions |
| `GET` | `/api/analytics` | CEDeC / Employer | Live employability, gig-work & multi-year cohort KPIs |
| `GET` | `/api/export/csv` | CEDeC Only | Deduplicated, formula-safe CSV export for MOHE/management |

### Built-In Security Controls (`lib/security.js` & `vercel.json`)
- **Password Hashing:** `crypto.scryptSync` with per-user 16-byte random salt + `crypto.timingSafeEqual`.
- **Stateless Auth:** HMAC-SHA256 signed JWT stored in `HttpOnly; SameSite=Lax; Secure` cookies.
- **RBAC:** Server-side role checks on every route (`graduate`, `cedec_admin`, `employer`).
- **PDPA 2010 Privacy-by-Design:** Active server guard rejecting MyKad/IC numbers or image fields; employer preview masks personal email/phone until formally referred by CEDeC.
- **Hardening:** Security headers in `vercel.json`, HTML escaping against XSS, CSV formula-injection neutralization, and Supabase Row Level Security (RLS).
