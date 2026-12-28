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

## 2. Running locally

Use Node 24.12 or newer. Tested on Node 26.14 and npm 11.21. Run these commands in the extracted folder.

```sh
npm ci
npm run lint
npm test
npm run build
npm run preview
```

Open http://127.0.0.1:4173 and select **Try Live Demo**. The preview runs the built client and the Express API with disposable sample data, even when persistent credentials exist. Switch roles within one demo to follow a hiring cycle. Restarting clears this data. Use `npm run dev` for development on port 3000. The original landing page needs internet access for Google Fonts.

After the build, `npm run test:browser` starts a separate local demo on port 43859 and uses installed Chrome. For Playwright Chromium, run `npx playwright install chromium` and set the environment variable `QA_BROWSER` to `chromium`. The lint script runs TypeScript without emitting files. PDF tests use PDF.js from the lockfile.

## 3. Recruitment

- Graduates can filter and save opportunities, answer questions, approve a résumé snapshot, track interviews, withdraw and revoke access. Referral sharing has separate consent.
- Employers can manage advertisements, screening questions, shortlists, interviews and decisions. Private talent requests stay separate from job ads.
- CEDeC can filter the directory by academic stage and preferences, record company contact stages, refer groups against a request, track results and inspect placement totals.

## 4. Persistent pilot

Keep signing and database secrets on the server. See `.env.example`. Set `NODE_ENV=production`, a random `JWT_SECRET` of at least 32 characters, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`). Run `npm run build` and `npm start` behind HTTPS. Without Supabase credentials storage is temporary. Isolated demos remain separate from persistent accounts.

1. Back up the database and rehearse on an isolated copy. Follow `database/STEP_5B2_MIGRATION_GUIDE.md` to verify the base schema and profile foundation. Never reinitialise an existing database with schema.sql.
2. With `SAHARA_RECRUITMENT=0`, inspect `database/recruitment_preflight.sql` results for missing dependencies, conflicting names, unexpected key types and duplicate histories. Resolve discrepancies before proceeding.
3. Once approved, apply `database/recruitment.sql` once. Run `database/recruitment_verify.sql`. Expect five tables with every check true, three new columns and three enabled triggers. The rollback fixture `database/recruitment_fixture.sql` is for a disposable local database only.
4. Set `SAHARA_RECRUITMENT=1`, restart and test all three roles in staging before a live rollout. The app runs no automatic migrations.
5. To disable persistent recruitment, set the flag to 0 and restart. Existing records and database triggers remain. For a full reversal, restore the backup to an isolated instance and reconcile subsequent writes before switching over.

## Release walkthrough

This single-institution MVP uses one server process for temporary demo sessions. A static host cannot run its Express API. Use a Node host with install command `npm ci`, build command `npm run build` and start command `npm start`. Configure JWT_SECRET before starting. Keep Supabase settings blank for a sample-only demonstration. Never collect real student data in temporary storage.

For an existing AI Studio app, pull the updated branch in the existing project. Check the preview and the server secrets before publishing. The public page retains the original design. Select Try Live Demo to enter a role.

1. In Employer → Recruitment, create an internship with a required question. Publish it and send a separate private hiring request.
2. Switch to CEDeC in the same demo. Download the vacancy poster. Open Employer Requests, compare candidates and confirm a referral batch.
3. Switch to Graduate → Opportunities. Save the listing, answer the question, review the CV and approve the application.
4. Switch to Employer → Applicants and review the submitted answers and approved CV. Shortlist, schedule an interview, record an offer and then a placement.
5. Open CEDeC reports. Check current stages, placements and filtered CSV. Training counts include typed applications and referrals linked to typed requests. Older applications without a type use the current listing. Untyped referrals count only toward total placements.
6. For staging, use separate real test accounts. Check /api/health, restart the server, confirm saved records remain, and retest CV access after withdrawal. After publishing repeat the role checks and a PDF download against the published address.

The server checks column availability before serving persistent recruitment. Database permissions, triggers and constraints require the SQL checks in section 4. The first successful schema check is cached until restart. This release adds matching explanations, stage charts, training totals, vacancy posters for officers and filtered reports to the previous recruitment workflows. Faculty and PKLI contributions remain staff-mediated via the current career centre. No separate institutional accounts are provisioned by the app.
