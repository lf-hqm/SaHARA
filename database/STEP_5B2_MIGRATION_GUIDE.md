# SaHARA — Step 5B.3f.1 Database Migration, Verification & Recovery Guide (PG 17.12 Runtime-Corrected)

> **STATUS: PREPARATION ONLY — DO NOT EXECUTE AGAINST LIVE SUPABASE WITHOUT EXPLICIT PROJECT OWNER APPROVAL (STEP 5B.3)**
>
> **RM0-COMPATIBLE PROCESS**: This guide assumes the **Supabase Free Plan** (no automated daily backups, no Point-in-Time Recovery / PITR, 500 MB PostgreSQL limit, 1 GB Storage limit). Zero paid services or add-ons are required.

---

## 0. Verified Live Supabase Baseline & Compatibility Corrections (5B.3b.1 & 5B.3f.1)

### 0.1 Verified Live Read-Only Preflight Snapshot (PostgreSQL 17.12)
The completed read-only live Supabase preflight confirmed:
- **PostgreSQL engine**: **PostgreSQL 17.12** (PG 17 `MAINTAIN` privilege active).
- **Existing schema inventory**: **5 application tables** (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`), **83 columns**, **15 constraints**, **7 indexes**, and **RLS enabled on all 5 tables**.
- **Verified live `public.users.role` CHECK constraint**: `CHECK (role = ANY (ARRAY['graduate'::text, 'cedec_admin'::text, 'employer'::text]))`.
- **Recorded snapshot data & privilege posture**: **0 existing application records** at the recorded snapshot; **0 explicit column-level grants**; **no parent role memberships** for `anon`, `authenticated`, or `service_role`; **60 confirmed unnecessary table grants** across the 5 existing application tables; `public.register_graduate_atomic` RPC remains **absent**.
- **Proposed Step 5B.2 availability**: All **15 proposed `graduate_profiles` column names** are available; `public.graduate_private_profiles` is absent; no detected proposed constraint or index naming conflicts in the returned inventories; **no Step 4 tables exist**.

> **Empty-Table Integrity Caveat**: Because the recorded snapshot contained 0 application rows, empty-table integrity checks do **NOT** prove compatibility with populated production data if records are inserted before Step 5B.3 execution. Re-run `database/preflight_step_5b2.sql` immediately before Step 5B.3 (and right after `pg_dump`) to confirm live data integrity at execution time.

### 0.2 Step 5B.3b.1 PostgreSQL Compatibility Corrections Applied Across All 5 SQL Scripts
1. **`DB5-009` — Corrected `PUBLIC` Privilege Inspection**: In PostgreSQL, `PUBLIC` is a pseudo-grantee (OID `0`), not a catalog role (`pg_roles`), so `has_table_privilege('public', ...)` and `has_function_privilege('public', ...)` fail with `ERROR: role "public" does not exist`. All 5 SQL scripts now inspect `PUBLIC` exclusively via PostgreSQL ACL catalog metadata (`aclexplode(COALESCE(c.relacl, acldefault('r', c.relowner)))` for tables, `aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner)))` for functions — catching both explicit `PUBLIC` grants and default `proacl IS NULL` `EXECUTE` — and `aclexplode(a.attacl)` for explicit column grants where `acl.grantee = 0`), while retaining `has_table_privilege()` / `has_function_privilege()` (including `WITH GRANT OPTION`) for actual roles (`anon`, `authenticated`, `service_role`).
2. **`DB5-010` — Corrected PostgreSQL ARE Role Constraint Normalisation**: In PostgreSQL POSIX/ARE regular expressions, `\b` represents ASCII backspace (`0x08`), not a word boundary, which previously prevented `::text\b` from stripping `::text` casts on the verified live constraint `CHECK (role = ANY (ARRAY['graduate'::text, 'cedec_admin'::text, 'employer'::text]))`. Preflight Check 03, Migration Sections `1d` & `5g`, and Verify 08 now use `::text(?![A-Za-z0-9_])` and `[[:space:]]+`, while strictly enforcing exact 3-role parity (`cedec_admin`, `employer`, `graduate`), `TEXT NOT NULL`, non-generated/non-identity, single validated single-column CHECK, and rejecting extra/missing/duplicate roles or `OR TRUE` bypasses.
3. **Additional Manual-Preflight Gap Closures**:
   - Expanded Step 4 exclusion checks to all **8** object names (`institutions`, `account_requests`, `registration_requests`, `admin_audit_logs`, `audit_logs`, `super_admins`, `account_approvals`, `institution_company_partnerships`).
   - Checked proposed index names against **all `pg_class` relation kinds** (not only `relkind IN ('i', 'I')`) to catch collisions with tables, views, sequences, or composite types in `public`.
   - Replaced `id LIKE '%\%'` (broken because `\` is PostgreSQL `LIKE`'s default escape character) with `position('\' IN id) > 0` alongside `position('/' IN id) > 0`, `position('..' IN id) > 0`, and `btrim(id) = ''`.
   - Hardened Migration Section `5g` post-DDL role constraint re-assertion to perform the full canonical check matching Section `1d`.

### 0.3 Step 5B.3f.1 Confirmed PostgreSQL 17.12 Runtime Finding & Catalog-Type Audit Fixes
During isolated local PostgreSQL 17.12 testing (`sahara_test`), after `remediation_step_5b2_existing_table_privileges.sql` and `remediation_step_5b2_register_rpc.sql` both succeeded and verified cleanly, `migration_5b2_profile_foundation.sql` aborted in Section `1d` (`DB5-001`) with:
`Step 5B.2c aborted (DB5-001): public.users.role column definition is incompatible (type=text, not_null=true, gen=, ident=).`

1. **Confirmed Root Cause (`CHAR(1)` vs `pg_catalog."char"`)**:
   - `pg_attribute.attgenerated` and `pg_attribute.attidentity` use PostgreSQL's internal 1-byte `pg_catalog."char"` type, NOT SQL `CHAR(1)` (`bpchar(1)`).
   - Declaring `v_role_gen CHAR(1)` and `v_role_ident CHAR(1)` in Section 1 (lines 72–73) AND Section 5g (lines 644–645) caused `v_role_gen <> ''` and `v_role_ident <> ''` to evaluate to `TRUE` on normal non-generated, non-identity columns (`attgenerated::char(1) <> ''` is `TRUE` while `attgenerated <> ''` is `FALSE`).
   - **Fix**: Replaced both variable declaration pairs with `pg_catalog."char"`, switched comparisons to explicit NULL-safe `IS DISTINCT FROM ''::pg_catalog."char"`, and applied consistent `pg_catalog."char"` comparisons across `preflight_step_5b2.sql`, `migration_5b2_profile_foundation.sql`, and `verify_step_5b2.sql`.
2. **Additional Catalog-Type Runtime Defects Caught & Fixed During Full Audit**:
   - **`name[]` vs `text[]` array equality mismatch (`ARRAY_AGG`)**: In `migration_5b2_profile_foundation.sql` (Sections `5c` & `5d`) and `verify_step_5b2.sql` (Verifies `03` & `04`), `ARRAY_AGG(a.attname ...)` and `ARRAY_AGG(opc.opcname ...)` return `name[]`, whereas expected column/opclass arrays are `text[]`. PostgreSQL's polymorphic `=(anyarray, anyarray)` operator used by `IS DISTINCT FROM` raises `ERROR: operator does not exist: name[] = text[]`. Fixed all 10 `ARRAY_AGG` sites to cast `a.attname::TEXT` and `opc.opcname::TEXT`.
   - **1-byte diagnostic truncation (`COALESCE(NULLIF(a.attgenerated, ''), 'none')`)**: In `migration_5b2_profile_foundation.sql` Section `1c`, `NULLIF(a.attgenerated, '')` returned `pg_catalog."char"`, coercing `'none'` to 1-byte `'n'`. Fixed to `COALESCE(NULLIF(a.attgenerated::TEXT, ''), 'none')` (and matching `v_role_gen::TEXT` / `v_role_ident::TEXT` formatting in Sections `1d` & `5g`).
   - **Defensive `NULL::numeric(5,2)` default regex**: Expanded `^NULL(::[a-z0-9_ ()]+)?$` to `^NULL(::[a-z0-9_ (),]+)?$` in `migration_5b2_profile_foundation.sql` (Sections `5a` & `5b`) and `verify_step_5b2.sql` (Verifies `01` & `02`).

---

## 1. Exact Preparation Files & Execution Order

| Order | File Path | Mode | Mandatory / Optional | Purpose |
| --- | --- | --- | --- | --- |
| 1 | `database/preflight_step_5b2.sql` | **Read-Only (`READ ONLY` txn)** | **Mandatory** | Runs 20 numbered metadata/count checks (`PASS`/`FAIL`/`WARNING`/`REVIEW`) establishing the live baseline before any DDL is approved (including PG 17.12 `PUBLIC` ACL and `users.role` checks). |
| 2 | *(External manual backup)* `pg_dump` | **Read-Only Logical Export** | **Mandatory Blocker** | Produces a local protected custom-format `.dump` backup and verifies archive readability (`pg_restore --list`) + restore readiness. |
| 3 | `database/migration_5b2_profile_foundation.sql` | **Strict One-Time Transactional DDL** | **Mandatory (Step 5B.3)** | Adds 15 optional/defaulted columns to `public.graduate_profiles`, composite uniqueness `(id, user_id)`, 2 justified partial btree indexes, and `public.graduate_private_profiles` with owner-bound `profile_photo_path`, RLS, 0 policies, and least-privilege `service_role` CRUD. |
| 4 | `database/verify_step_5b2.sql` | **Read-Only (`READ ONLY` txn)** | **Mandatory (Step 5B.3)** | Independently verifies final schema, exact `users.role` constraint, all 22 constraints, all 5 indexes, RLS, effective/direct/column/grant-option privileges (including `PUBLIC` OID `0`), record preservation, and absence of all 8 Step 4 objects (`CRITICAL` vs `INFO`). |
| 5 | `database/remediation_step_5b2_existing_table_privileges.sql` | **Targeted Transactional Grant Fix** | **Optional (Separate Approval)** | Removes the 60 confirmed excess grants (`PUBLIC`/`anon`/`authenticated` grants and `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN`/`GRANT OPTION` on `service_role`) on the 5 baseline tables while preserving `service_role` CRUD (`SELECT, INSERT, UPDATE, DELETE`) and RLS without touching Supabase event triggers, managed role memberships, or global `ALTER DEFAULT PRIVILEGES`. |
| 6 | `database/remediation_step_5b2_register_rpc.sql` | **Transactional RPC Install** | **Optional (Separate Approval)** | Restores the confirmed-absent `public.register_graduate_atomic(JSONB, JSONB)` RPC using `SECURITY INVOKER`, `SET search_path = public`, schema-qualified tables, graduate-only enforcement, and `EXECUTE` restricted exclusively to `service_role`. Aborts safely if any function of that name already exists. |

---

## 2. How to Identify the Correct Supabase Project (Avoid Wrong-Environment Mistakes)

Before opening SQL Editor or running `pg_dump`, verify you are connected to the **exact intended SaHARA Supabase project**:

1. Sign in to [supabase.com/dashboard](https://supabase.com/dashboard) and select the **SaHARA** project.
2. Open **Project Settings → General** and note the **Reference ID** (`<PROJECT_REF>`, a 20-character lowercase identifier) and **Project URL** (`https://<PROJECT_REF>.supabase.co`).
3. Confirm `<PROJECT_REF>` matches the `SUPABASE_URL` configured in your Google AI Studio / production environment secrets (compare only the public project URL hostname — never copy or paste secret keys into chat, notes, or files).
4. In **SQL Editor**, check the project name banner in the top-left header before clicking **Run**.
5. Run **Preflight Check 01** first and verify `database_name = 'postgres'` and expected PostgreSQL major version.

---

## 3. Running the Read-Only Preflight in Supabase SQL Editor & Interpreting Every Result

### Why Run Numbered Blocks?
`database/preflight_step_5b2.sql` contains 20 `SELECT` checks wrapped in `BEGIN TRANSACTION READ ONLY; ... COMMIT;`. In the **Supabase Dashboard SQL Editor**, executing multiple `SELECT` statements in one click sometimes displays **only the last result table** in the UI.

To inspect every check reliably in Supabase SQL Editor, run the file either:
- Via `psql` (`psql -f database/preflight_step_5b2.sql`, which prints all 20 result sets), **OR**
- By copying and running each numbered `CHECK 01` through `CHECK 20` query block one at a time from `database/preflight_step_5b2.sql` in Supabase SQL Editor (each block is a standalone read-only `SELECT` query!).

### Preflight Result Interpretation Guide (Checks 01–20)

| Check ID | What It Checks | Expected Result to Proceed | Stop / Action Required If Not Expected |
| --- | --- | --- | --- |
| `01_postgres_version_and_role` | PG major version, PG 17+ `MAINTAIN` flag, `current_user` | `status = 'PASS'`; note `server_version_num` (e.g. `170004` = PG 17) | Ensure your local `pg_dump` matches or exceeds this PG major version. |
| `02_core_tables_rls_triggers_rules` | 5 core tables exist, ownership, RLS enabled, 0 policies, 0 unexpected custom triggers/rewrite rules; absence of `graduate_private_profiles` & all 8 Step 4 objects | All 5 core tables: `table_exists = true`, `rls_enabled = true`, `rls_policy_count = 0`, `status = 'PASS'` | **STOP** if any core table is missing or `graduate_private_profiles`/any of the 8 Step 4 objects exist (`FAIL`). Review any custom triggers/rules (`REVIEW`). |
| `03_exact_users_role_constraint` | **DB5-001 / DB5-010**: `users.role` is `text NOT NULL` (non-generated, non-identity), exactly 1 validated single-column CHECK permitting `{cedec_admin, employer, graduate}` using PG ARE `::text(?![A-Za-z0-9_])` normalisation | `status = 'PASS'`, `permitted_roles_extracted = {cedec_admin,employer,graduate}` | **STOP immediately** on `FAIL`. Do not run the migration until the role constraint discrepancy is reviewed. |
| `04_baseline_key_columns` | `users.id`, `users.role`, `graduate_profiles.id`, `graduate_profiles.user_id` are `text NOT NULL` | All 4 rows `status = 'PASS'` | **STOP** on `FAIL`. |
| `05_existing_column_definitions` | Full catalog dump of existing columns, typmods, defaults | Informational baseline reference | Save output for audit records. |
| `06_existing_constraints` | Existing PK/UNIQUE/FK/CHECK constraints and `is_validated` | All constraints `is_validated = true` (`PASS`) | Investigate any `WARNING` (`is_validated = false`). |
| `07_existing_indexes` | Existing indexes, access methods, `indisvalid`, `indisready` | All rows `status = 'PASS'` | **STOP** if any existing index is invalid (`FAIL`). |
| `08_direct_table_acls` | Direct ACLs (including `PUBLIC` OID `0` and `is_grantable`) on core tables | `service_role` CRUD only (`PASS`); `REVIEW` flags excess grants | Confirmed 60 excess grants in PG 17.12 live baseline -> approve optional **Script #5** (`remediation_step_5b2_existing_table_privileges.sql`). |
| `09_effective_table_privileges` | **DB5-009**: `PUBLIC` via `aclexplode(COALESCE(relacl, acldefault('r', relowner)))` (`grantee = 0`, including `is_grantable`) and `anon`/`authenticated`/`service_role` via `has_table_privilege` (including `WITH GRANT OPTION`) | Only `service_role` `SELECT/INSERT/UPDATE/DELETE` (`PASS`) | If `PUBLIC`/`anon`/`authenticated` or `TRUNCATE`/`REFERENCES`/`TRIGGER`/`MAINTAIN`/`GRANT OPTION` appear (`REVIEW`), confirm approval of **Script #5**. |
| `10_column_privileges` | Explicit column-level grants (`pg_attribute.attacl`) | 0 rows returned | Confirmed 0 rows in live baseline; if any rows appear (`REVIEW`), **Script #5** cleans them up. |
| `11_role_memberships` | `pg_auth_members` inheritance for Supabase roles | Informational (`REVIEW`) — **never modify** | Confirmed no parent memberships for `anon`/`authenticated`/`service_role`. |
| `12_default_privileges` | `pg_default_acl` in `public` schema | Informational (`REVIEW`) — **never modify globally** | Explains whether new tables auto-receive grants (explicitly revoked inside the migration). |
| `13_registration_rpc_status` | **DB5-009**: `public.register_graduate_atomic` existence, owner, signature, `SECURITY INVOKER`, complete effective function ACL (including `proacl IS NULL` default `PUBLIC` `EXECUTE`) | `PASS` (exists & secure) or `REVIEW` (absent) | Confirmed `rpc_exists = false` (`REVIEW`) in live baseline -> confirm whether to approve optional **Script #6**. If `WARNING`, inspect live function definition manually (do NOT overwrite). |
| `14_proposed_column_conflicts` | **DB5-002**: All 15 proposed `graduate_profiles` columns | All 15 rows: `already_exists = false`, `status = 'PASS'` | **STOP** if ANY row is `FAIL` (strict one-time migration will refuse to run). |
| `15_table_conflicts_and_step4_check` | **DB5-003**: `graduate_private_profiles` and all 8 excluded Step 4 objects absent | All 9 rows: `currently_exists = false`, `status = 'PASS'` | **STOP** if ANY row is `FAIL`. |
| `16_proposed_constraint_conflicts` | **DB5-004**: All 20 proposed constraint names absent | All 20 rows: `already_exists = false`, `status = 'PASS'` | **STOP** if ANY row is `FAIL`. |
| `17_proposed_index_conflicts` | **DB5-005**: All 5 proposed index names checked against **all `pg_class` relation kinds** in `public` | All 5 rows: `already_exists = false`, `status = 'PASS'` | **STOP** if ANY row is `FAIL` (reports `existing_relkind`). |
| `18_ownership_and_fk_integrity` | Orphaned profiles, NULL keys, duplicate `user_id`, unsafe `graduate_id` chars (`position()` for `/`, `\`, `..`, blank), invalid roles | All counts = `0`, `status = 'PASS'` | **STOP** on `FAIL`. Re-verify immediately before Step 5B.3 (empty-table snapshot does not cover later writes). |
| `19_baseline_record_counts` | Baseline aggregate row counts (no PII) | Record all 8 counts | Compare with Post-Migration Verify 09. |
| `20_database_size_check` | DB size vs 500 MB Free Plan read-only limit | `pct_of_500mb_free_limit < 70%` (`PASS`) | **STOP** if `>= 85%` (`FAIL`); review storage cleanup if `>= 70%` (`WARNING`). |

---

## 4. Secure RM0 Backup, Credential Protection & Restore Readiness (MANDATORY BLOCKER)

### Official Supabase Free Plan Backup Limitations
Verified against official Supabase documentation:
- **Free Plan includes ZERO automated daily backups and ZERO Point-in-Time Recovery (PITR).**
- **Free Plan PostgreSQL quota is 500 MB** (database enters read-only mode if exceeded).
- Therefore, a **manual logical backup via `pg_dump` is mandatory** before Step 5B.3.

> **BACKUP BLOCKER RULE**: If you cannot execute a working `pg_dump` and verify archive readability (for example, `pg_dump` is not installed locally, version mismatch prevents dumping, or network connectivity fails), **DO NOT RUN THE MIGRATION**. Treat lack of a verified backup as a hard **MIGRATION BLOCKER** until resolved.

### 4.1 Obtaining a Secure Backup WITHOUT Exposing Credentials

**NEVER** put your database password directly inside a shell command string (`postgresql://postgres:MY_PASSWORD@...`) because it gets saved in shell history (`~/.bash_history` / `~/.zsh_history`) and visible in process lists (`ps aux`).

Instead, use the PostgreSQL interactive password prompt (`-W`) or a temporary `.pgpass` / environment variable prompted interactively without echoing:

```bash
# 1. Confirm your local pg_dump major version matches or exceeds Preflight Check 01
pg_dump --version

# 2. Prompt for the Supabase database password securely (not saved in command history)
read -s -p "Enter Supabase DB password: " PGPASSWORD
export PGPASSWORD
echo ""

# 3. Take a custom-format logical backup of the public schema
#    Use Direct Connection host (db.<PROJECT_REF>.supabase.co:5432) or
#    Supabase Session Pooler host (aws-0-<REGION>.pooler.supabase.com:5432 with user postgres.<PROJECT_REF>)
BACKUP_FILE="sahara_pre_5b2_$(date -u +%Y%m%dT%H%M%SZ).dump"
pg_dump \
  --host="db.<PROJECT_REF>.supabase.co" \
  --port=5432 \
  --username="postgres" \
  --dbname="postgres" \
  --schema=public \
  --format=custom \
  --no-owner \
  --file="$BACKUP_FILE"

# 4. Immediately clear PGPASSWORD from the shell environment and restrict file permissions
unset PGPASSWORD
chmod 600 "$BACKUP_FILE"
```

### 4.2 Protecting PDPA Data & Never Uploading Backups to GitHub

- The `.dump` archive contains **real Malaysian personal data** (`full_name`, `email`, `phone`) governed by Malaysia's **Personal Data Protection Act 2010 (PDPA)** as well as **scrypt password hashes** (`users.password_hash`).
- **NEVER** place `.dump` or `.sql` backup files inside the SaHARA Git repository folder or push them to GitHub (even private repositories). Save backups in a separate local directory outside the repo (e.g., `~/sahara-backups-offline/`).
- **NEVER** send backup files via WhatsApp, email, Slack, or unencrypted cloud links.
- Store encrypted at rest (for example, inside an encrypted macOS/Windows volume or `gpg -c "$BACKUP_FILE"`) and securely delete temporary local backups after Step 5B.3 verification is signed off and the approved retention window ends.

### 4.3 Distinguishing Archive Readability vs Actual Restore Readiness

Two different verification levels exist — do **not** confuse them:

1. **Level 1 — Archive Readability & Structural Completeness Check (Mandatory minimum before Step 5B.3)**:
   Proves the `.dump` file is non-empty, uncorrupted, readable by `pg_restore`, and contains DDL + `TABLE DATA` for all 5 core tables:
   ```bash
   # Verify non-zero file size & record SHA-256 checksum
   ls -lh "$BACKUP_FILE"
   sha256sum "$BACKUP_FILE"

   # Confirm archive is readable and includes all 5 core tables + their data sections
   pg_restore --list "$BACKUP_FILE" | grep -E "TABLE (DATA )?public (users|companies|graduate_profiles|referrals|employer_demands)"
   ```
   You MUST see both `TABLE public <name>` and `TABLE DATA public <name>` entries for all 5 tables (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`).
   > **Important limitation**: `pg_restore --list` confirms **archive readability only** — it does **not** prove the SQL statements inside the archive will restore cleanly without errors on a target PostgreSQL server.

2. **Level 2 — Actual Restore Readiness Test (Strongly Recommended when a disposable local PostgreSQL instance is available)**:
   Restores the `.dump` archive into a **completely isolated, local disposable database** (NEVER against live Supabase!) and compares row counts with Preflight Check 19:
   ```bash
   createdb sahara_restore_test_local
   pg_restore --dbname=sahara_restore_test_local --no-owner --no-privileges --exit-on-error "$BACKUP_FILE"
   psql -d sahara_restore_test_local -c "SELECT (SELECT COUNT(*) FROM public.users) AS users, (SELECT COUNT(*) FROM public.graduate_profiles) AS profiles, (SELECT COUNT(*) FROM public.companies) AS companies, (SELECT COUNT(*) FROM public.referrals) AS referrals, (SELECT COUNT(*) FROM public.employer_demands) AS demands;"
   dropdb sahara_restore_test_local
   ```

---

## 5. Maintenance Window, Concurrency & Repeated-Execution Policy

### 5.1 Maintenance Window & Concurrency Considerations
- Schedule a brief **5–10 minute low-traffic maintenance window** (e.g., late evening MYT) before executing Step 5B.3.
- `migration_5b2_profile_foundation.sql` sets `SET LOCAL lock_timeout = '5s'` and `SET LOCAL statement_timeout = '30s'`. Brief `ACCESS EXCLUSIVE` locks are acquired on `public.graduate_profiles` while adding nullable/defaulted metadata-only columns and constraints; if an active query blocks the lock for > 5 seconds, the migration aborts cleanly without queuing production traffic.
- **Record-Count Comparison Caveat**: Comparing preflight row counts (Check 19) with post-migration row counts (Verify 09) alone **does NOT prove zero records were modified**, and if users actively register during the migration window, legitimate concurrent writes can legitimately increase `users_count` / `graduate_profiles_count`. Running during a brief low-traffic window minimizes noise, while the migration itself performs **zero `INSERT`, `UPDATE`, or `DELETE`** statements on existing tables.

### 5.2 Strict One-Time Migration Policy (DB5-008)
`database/migration_5b2_profile_foundation.sql` enforces a **Strict One-Time Migration Policy**:
- It deliberately avoids `IF NOT EXISTS` on columns, constraints, indexes, and `graduate_private_profiles`.
- Before applying any DDL, Section 1 verifies that **none** of the 15 proposed columns, 20 proposed constraints, 5 proposed indexes, or `public.graduate_private_profiles` already exist.
- If the script is run a second time (or against a partially drifted database), Section 1 immediately raises an exception, rolls back with zero changes, and instructs the operator to inspect the state via `database/verify_step_5b2.sql`.

---

## 6. Recognising a Failed Transaction & Post-Commit Recovery

> **NEVER run automatic destructive rollback scripts (`DROP TABLE`, `DROP COLUMN`) against production without explicit owner review.**

### 6.1 How to Recognise a Failed Transaction (Before `COMMIT`)
Because the entire `migration_5b2_profile_foundation.sql` runs inside one `BEGIN; ... COMMIT;` transaction:
- If any precondition (Section 1), DDL statement (Sections 2–4), lock/statement timeout, or pre-commit assertion (Section 5) fails, Supabase SQL Editor / `psql` displays an `ERROR: Step 5B.2c ...` message and **PostgreSQL automatically rolls back the entire transaction**.
- **How to verify that a failed migration did NOT commit**:
  Re-run **Preflight Checks 14, 15, 16, and 17** (`database/preflight_step_5b2.sql`). Every proposed column, table, constraint, and index MUST still report `already_exists = false` / `currently_exists = false` (`PASS`).
- Do **not** blindly re-run the migration after a failure; diagnose the exact `ERROR:` message first.

### 6.2 How to Recover After a Successful Migration (`COMMIT`) If a Problem Is Discovered
Because Step 5B.2 is strictly additive and active Step 5B.1 endpoints do not write to the new columns or `graduate_private_profiles`:
1. **Preferred Recovery (Safe Forward-Fix)**: Leave existing data completely untouched and prepare a small, reviewed forward-fix SQL migration (e.g., adjusting a constraint or index) rather than dropping objects or rolling back the whole database.
2. **Why Restoring an Old Backup Is Dangerous**: Restoring the pre-migration `pg_dump` archive **permanently overwrites and deletes every user registration, profile edit, referral, company verification, and employer demand created after the backup timestamp**. Only consider a backup restore if there is an active write freeze with zero post-backup data and explicit written project owner approval.

---

## 7. Optional Remediation Scripts: Impact Assessment

### 7.1 Existing Table Privilege Remediation (`database/remediation_step_5b2_existing_table_privileges.sql`)
Uses **targeted revocations** (revokes all grants from `PUBLIC`, `anon`, `authenticated`; revokes only `TRUNCATE`, `REFERENCES`, `TRIGGER`, PG 17+ `MAINTAIN`, and `GRANT OPTION` from `service_role`; cleans any residual column-level grants; preserves `service_role` CRUD and RLS without modifying role memberships or global default privileges).

| Active SaHARA Workflow | Backend Operations (`src/server/db.ts`, via `service_role`) | Expected Impact |
| --- | --- | --- |
| 1. Graduate Registration | `INSERT` into `users`, `graduate_profiles` (or `register_graduate_atomic`) | **None (Preserved)** |
| 2. Sign-In | `SELECT` from `users` by normalized email | **None (Preserved)** |
| 3. Graduate Profile View & Edit | `SELECT` / `UPDATE` on `graduate_profiles` (owner-only) | **None (Preserved)** |
| 4. CEDeC Directory | `SELECT` on `graduate_profiles` | **None (Preserved)** |
| 5. Employer Verification | `SELECT` / `UPDATE` on `companies` | **None (Preserved)** |
| 6. Referral Management | `SELECT` / `INSERT` / `UPDATE` on `referrals` + `graduate_profiles` / `companies` | **None (Preserved)** |
| 7. Hiring Demands | `SELECT` / `INSERT` / `UPDATE` on `employer_demands` | **None (Preserved)** |
| 8. CSV Exports | `SELECT` on `graduate_profiles` | **None (Preserved)** |
| 9. Analytics | `SELECT` aggregates across the 5 core tables | **None (Preserved)** |

### 7.2 Atomic Registration RPC Restoration (`database/remediation_step_5b2_register_rpc.sql`)
- Run **ONLY** if Preflight Check 13 confirms `rpc_exists = false`.
- Restores `public.register_graduate_atomic(p_user JSONB, p_profile JSONB) RETURNS JSONB` matching `database/schema.sql:127-257` and `database/migration_2_0.sql:251-344` using `SECURITY INVOKER`, `SET search_path = public`, schema-qualified `public.users` and `public.graduate_profiles`, graduate-only enforcement, no role escalation, and `EXECUTE` restricted exclusively to `service_role`.
- Never overwrites an existing function (aborts with diagnostic metadata if found).

---

## 8. Privacy Activation Gate Before Step 5C (Mandatory Before Writing Any New Profile Field)

Currently, `src/shared/logic.ts:609-618` (`maskGraduateForEmployerPreview`) spreads the full graduate profile object (`{ ...profile, email: maskEmail(...), phone: maskPhone(...), portfolio_url: '' }`). **This pattern MUST be replaced before Step 5C enables writing any new profile columns.**

Before ANY endpoint reads or writes the 15 extended columns or `graduate_private_profiles`, Step 5C MUST implement and verify:

| Data Category | Authenticated Owner (`graduate`) | CEDeC Officer (`cedec_admin`) | Employer Masked Preview (`employer_preview_consent = true`) | Verified Employer with Authorised CEDeC Referral | Unauthenticated (`public`) |
| --- | --- | --- | --- | --- | --- |
| Legacy academic/skills/summary | Full | Full | Masked (`email`/`phone` masked, `portfolio_url = ''`) | Full | Blocked (`null`) |
| `academic_stage`, `opportunity_preference`, `expected_graduation_month`, `headline` | Full | Full | Allowed (`headline` scrubbed for accidental email/phone/URL) | Full | Blocked |
| `projects`, `activities_awards`, `detailed_certifications` | Full | Full | **Nested Redaction Mandatory**: strips `projects[].url`, `detailed_certifications[].credential_id` & `credential_url`, and scrubs embedded emails/phones/URLs from nested descriptions/highlights/achievements | Full | Blocked |
| `cgpa`, `cgpa_scale`, `additional_education`, `work_experiences` | Full | Full | **EXCLUDED** (requires explicit additional consent or authorised CEDeC referral — `ADDITIONAL_CONSENT_OR_REFERRAL_FIELDS`) | Allowed (authorised referral) | Blocked |
| `linkedin_url`, `github_url`, `other_links`, `current_location` | Full | Full | **EXCLUDED** | Allowed (authorised referral) | Blocked |
| `graduate_private_profiles` (`professional_references`, `profile_photo_path`, `resume_preferences`) | **Owner-Only** (`existing.user_id === session.sub`) | **NEVER** | **NEVER** | **NEVER** | **NEVER** |

Additional mandatory Step 5C verification gates:
- Replace `select=*` in `src/server/db.ts` (`listGraduates`, `findGraduateById`, `findGraduateByUserId`) with explicit column allowlists (`OWNER_PROFILE_ALLOWLIST` / `CEDEC_PROFILE_ALLOWLIST`).
- Enforce owner-only private profile retrieval and mutation (`session.role === 'graduate' && existing.user_id === session.sub`) in Express API routes — **do NOT rely on RLS alone**, because `service_role` bypasses RLS.
- Verify employer verification checks (`verification_status === 'verified'`), existing CSV export privacy, and full demo workspace isolation (zero demo writes to Supabase DB or Storage).

---

## 9. Reproducible Disposable PostgreSQL 17 Test Procedure (DB5-008 / DB5-009 / DB5-010 — 16 Required Scenarios)

Because no local PostgreSQL server (`psql`/`postgres`/`docker`/`podman`/`supabase`) is installed in the Google AI Studio build container, run this reproducible test suite against a **disposable local PostgreSQL 17 instance** (e.g., local PostgreSQL 17.12 or `docker run --rm -e POSTGRES_PASSWORD=test -p 55432:5432 postgres:17`) — **NEVER against the live Supabase project** — before executing Step 5B.3:

```bash
# 0. Verify you are connected ONLY to localhost disposable DB (NEVER supabase.co)
export PGHOST=127.0.0.1 PGPORT=55432 PGUSER=postgres PGPASSWORD=test
psql -d postgres -c "SELECT inet_server_addr(), current_database(), version();"

# Create Supabase-equivalent non-superuser application roles in disposable cluster
psql -d postgres <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
END $$;
SQL
```

### Run All 16 Verification Scenarios (Synthetic Records Only)

1. **Test 1 — Valid live-equivalent `users.role` constraint (`DB5-010`)**:
   Create `sahara_test_clean`, load `database/schema.sql`, confirm `pg_get_constraintdef` renders `CHECK ((role = ANY (ARRAY['graduate'::text, 'cedec_admin'::text, 'employer'::text])))` (or live PG 17.12 equivalent), seed 3 synthetic rows (`graduate`, `cedec_admin`, `employer`) + 1 synthetic `graduate_profiles` row (`grad-syn-001` / `user-syn-001`), and run `database/preflight_step_5b2.sql` -> Check 03 MUST report `status = 'PASS'` with `permitted_roles_extracted = {cedec_admin,employer,graduate}` and zero `role "public" does not exist` errors across all 20 checks.
2. **Test 2 — Rejection of invalid `users.role` constraints (`DB5-001` / `DB5-010`)**:
   In fresh DB `sahara_test_bad_role` loaded with `database/schema.sql`, test each invalid variant independently:
   - Extra role (`'super_admin'`),
   - Missing role (omitting `'employer'`),
   - Duplicate role literal (`ARRAY['graduate'::text, 'graduate'::text, 'cedec_admin'::text, 'employer'::text]`),
   - `OR TRUE` bypass (`CHECK (role = ANY (ARRAY['graduate'::text, 'cedec_admin'::text, 'employer'::text]) OR TRUE)`),
   - `NOT VALID` constraint, and
   - Nullable `users.role` (`DROP NOT NULL`).
   In every case, `preflight_step_5b2.sql` Check 03 MUST report `FAIL` and `migration_5b2_profile_foundation.sql` MUST abort in Section `1d` and roll back cleanly.
3. **Test 3 — Detection of `PUBLIC` table grants (`DB5-009`)**:
   In `sahara_test_privs`, execute `GRANT SELECT ON TABLE public.users TO PUBLIC;` and `GRANT INSERT ON TABLE public.users TO PUBLIC WITH GRANT OPTION;` -> `preflight_step_5b2.sql` Check 09 MUST detect `PUBLIC` (`has_privilege = true`, `has_grant_option = true`, `status = 'REVIEW'`) with zero `role "public" does not exist` errors.
4. **Test 4 — Detection of `PUBLIC` function `EXECUTE` grants & default function ACL (`proacl IS NULL`) (`DB5-009`)**:
   In `sahara_test_privs`, create a test function `public.register_graduate_atomic(p_user jsonb, p_profile jsonb)` WITHOUT revoking `PUBLIC` (so `proacl IS NULL`, granting default `PUBLIC` `EXECUTE` via `acldefault('f', proowner)`), then also test an explicit `GRANT EXECUTE ON FUNCTION ... TO PUBLIC WITH GRANT OPTION;` -> `preflight_step_5b2.sql` Check 13 and `verify_step_5b2.sql` Verify 11 MUST both detect `public_can_execute = true` (and `uses_default_function_acl = true` when `proacl IS NULL`) and flag `WARNING`/`REVIEW`.
5. **Test 5 — Actual role effective privileges & 60 simulated excess grants remediation (`DB5-006` / `DB5-009`)**:
   In `sahara_test_privs`, grant `ALL PRIVILEGES` (including PG 17 `MAINTAIN`) on all 5 core tables (`users`, `companies`, `graduate_profiles`, `referrals`, `employer_demands`) to `anon`, `authenticated`, and `service_role` (simulating the 60 confirmed excess grants on PG 17.12: `5 tables × (8 anon + 8 authenticated + 4 excess service_role) = 100` or exact 60 excess non-CRUD/client grants), verify Preflight Checks 08–09 report them, then run `database/remediation_step_5b2_existing_table_privileges.sql` -> MUST `COMMIT` cleanly, remove all excess `PUBLIC`/`anon`/`authenticated`/non-CRUD `service_role` grants, and preserve `service_role` `SELECT, INSERT, UPDATE, DELETE` (without `GRANT OPTION`) and RLS.
6. **Test 6 — Optional atomic registration RPC installation, success & rollback (`DB5-009`)**:
   In `sahara_test_clean` (where `public.register_graduate_atomic` is dropped/absent), run `database/remediation_step_5b2_register_rpc.sql` -> MUST `COMMIT` cleanly, verify `public_can_execute = false`, `anon_can_execute = false`, `authenticated_can_execute = false`, `service_role_can_execute = true`, `is_security_definer = false`, `search_path=public`; then verify:
   - Calling `public.register_graduate_atomic(valid_user_json, valid_profile_json)` as `service_role` succeeds and returns redacted user (`password_hash` omitted) + profile;
   - Calling with a non-graduate role (`'employer'` / `'cedec_admin'`) raises `42501` and rolls back;
   - Calling with a duplicate email or broken profile payload rolls back BOTH `public.users` and `public.graduate_profiles` atomically;
   - Re-running `remediation_step_5b2_register_rpc.sql` aborts safely without overwriting the existing function.
7. **Test 7 — Clean profile foundation migration & preservation of synthetic records**:
   Run `database/migration_5b2_profile_foundation.sql` against `sahara_test_clean` -> MUST `COMMIT` cleanly with zero errors; confirm synthetic `users` and `graduate_profiles` rows retain identical values, `academic_stage IS NULL`, `opportunity_preference IS NULL`, and `graduate_private_profiles` count = `0`.
8. **Test 8 — Exact 15 columns, `graduate_private_profiles`, 22 constraints, 5 indexes & privileges**:
   Run `database/verify_step_5b2.sql` -> ALL `CRITICAL` checks (Verify 01–10) MUST return `PASS` (including Verify 06 `PUBLIC` OID `0` & `anon`/`authenticated`/`service_role` privilege matrix, Verify 08 `users.role` constraint, and Verify 10 all 8 Step 4 objects absent). Also test inserting malformed JSONB `{}` into `other_links` -> MUST raise a clean CHECK violation (not a `cannot get array length of a scalar/object` runtime error).
9. **Test 9 — Rejection of incompatible pre-existing column (`DB5-002`)**:
   In fresh DB `sahara_test_bad_col` loaded with `database/schema.sql`, run `ALTER TABLE public.graduate_profiles ADD COLUMN cgpa NUMERIC(10,4);` then run `database/migration_5b2_profile_foundation.sql` -> MUST abort in Section `1e` with `DB5-002/DB5-008` error and roll back cleanly.
10. **Test 10 — Rejection of incompatible constraint (`DB5-004`)**:
    In fresh DB `sahara_test_bad_con` loaded with `database/schema.sql`, add a dummy constraint named `chk_gp_headline_length` -> MUST abort in Section `1g` with `DB5-004/DB5-008` error and roll back cleanly.
11. **Test 11 — Rejection of incompatible index or non-index `pg_class` relation name collision (`DB5-005`)**:
    In fresh DB `sahara_test_bad_idx` loaded with `database/schema.sql`, test both a dummy index AND a dummy view/table named `idx_graduate_profiles_academic_stage` -> Preflight Check 17 MUST report `FAIL` with `existing_relkind` and Migration Section `1h` MUST abort and roll back cleanly.
12. **Test 12 — Rejection of unsafe `graduate_id` characters (`/` / `\` / `..`)**:
    In fresh DB `sahara_test_bad_id`, seed a synthetic `graduate_profiles` row whose `id` contains a literal backslash (`grad\bad`) -> Preflight Check 18 (`position('\' IN id) > 0`) MUST report `unsafe_graduate_id_chars = 1` (`FAIL`) and Migration Section `1i` MUST abort cleanly.
13. **Test 13 — Rejection of mismatched private profile ownership (`DB5-003`)**:
    In `sahara_test_clean`, insert a second synthetic graduate (`grad-syn-002` / `user-syn-002`), then attempt `INSERT INTO public.graduate_private_profiles (graduate_id, user_id) VALUES ('grad-syn-001', 'user-syn-002');` -> MUST fail with foreign key violation on `fk_gpp_graduate_owner`.
14. **Test 14 — Rejection of another graduate's photo path (`DB5-007`)**:
    In `sahara_test_clean`:
    - `INSERT INTO public.graduate_private_profiles (graduate_id, user_id, profile_photo_path) VALUES ('grad-syn-001', 'user-syn-001', 'graduates/grad-syn-002/avatar.jpg');` -> MUST fail `chk_gpp_profile_photo_path`.
    - `INSERT INTO public.graduate_private_profiles (graduate_id, user_id, profile_photo_path) VALUES ('grad-syn-001', 'user-syn-001', 'graduates/grad-syn-001/avatar.webp');` -> MUST succeed.
    - Test `https://evil.com/a.jpg`, `graduates/grad-syn-001/../grad-syn-002/a.jpg`, `graduates/grad-syn-001/sub/a.jpg`, `graduates/grad-syn-001/a.svg`, and a 260-char path -> ALL MUST fail `chk_gpp_profile_photo_path`.
15. **Test 15 — Transaction rollback when a migration assertion fails**:
    In a copy of the migration inside `sahara_test_rollback`, intentionally inject a failing assertion in Section 5 (e.g., `RAISE EXCEPTION 'simulated assertion failure';`) and run -> confirm `graduate_private_profiles` and all 15 columns do NOT exist afterward (full atomic rollback).
16. **Test 16 — Safe behaviour when migration is executed a second time (Strict One-Time Policy)**:
    Re-run `database/migration_5b2_profile_foundation.sql` against `sahara_test_clean` -> MUST abort immediately in Section `1e` (`DB5-002/DB5-008`), roll back cleanly, and leave existing synthetic records and schema completely intact (`verify_step_5b2.sql` still passes 100%).

### 9.1 Step 5B.3f.1 Local PostgreSQL 17.12 Regression Test SQL (`DB5-001` & Catalog-Type Compatibility)

Run against a **disposable local PostgreSQL 17.12 database** (e.g., `sahara_test_reg`, NEVER live Supabase) to verify all 9 required regression cases after applying the Step 5B.3f.1 fix:

```bash
# 1. Fresh baseline database (normal text NOT NULL users.role passes DB5-001, migration + verify succeed, repeat run refused)
dropdb --if-exists sahara_test_reg && createdb sahara_test_reg
psql -v ON_ERROR_STOP=1 -d sahara_test_reg -f database/schema.sql
psql -v ON_ERROR_STOP=1 -d sahara_test_reg -f database/preflight_step_5b2.sql
psql -v ON_ERROR_STOP=1 -d sahara_test_reg -f database/migration_5b2_profile_foundation.sql
psql -v ON_ERROR_STOP=1 -d sahara_test_reg -f database/verify_step_5b2.sql
# Repeat run MUST fail cleanly in Section 1e (strict one-time protection):
psql -v ON_ERROR_STOP=1 -d sahara_test_reg -f database/migration_5b2_profile_foundation.sql || echo "EXPECTED: repeat run rejected"
```

```sql
-- 2. Isolated negative regression matrix on disposable clones (run each inside a fresh DB loaded with database/schema.sql,
--    then run database/migration_5b2_profile_foundation.sql and confirm DB5-001 abort + clean rollback):

-- Case A: Generated column on public.users.role -> MUST BE REJECTED by DB5-001 (gen=s)
ALTER TABLE public.users DROP COLUMN role;
ALTER TABLE public.users ADD COLUMN role TEXT NOT NULL GENERATED ALWAYS AS ('graduate') STORED
  CHECK (role IN ('graduate', 'cedec_admin', 'employer'));

-- Case B: Identity column on public.users.role (numeric identity) -> MUST BE REJECTED by DB5-001 (type=integer, ident=a)
ALTER TABLE public.users DROP COLUMN role;
ALTER TABLE public.users ADD COLUMN role INTEGER GENERATED ALWAYS AS IDENTITY;

-- Case C: Incompatible data type (VARCHAR(50)) -> MUST BE REJECTED by DB5-001 (type=character varying(50))
ALTER TABLE public.users ALTER COLUMN role TYPE VARCHAR(50);

-- Case D: Nullable required column -> MUST BE REJECTED by DB5-001 (not_null=false)
ALTER TABLE public.users ALTER COLUMN role DROP NOT NULL;

-- Case E: Missing column -> MUST BE REJECTED by DB5-001 (type=MISSING, not_null=MISSING, gen=MISSING, ident=MISSING)
ALTER TABLE public.users DROP COLUMN role;

-- Case F: Exact three-role CHECK constraint altered (extra role) -> MUST BE REJECTED by DB5-001
ALTER TABLE public.users DROP CONSTRAINT users_role_check;
ALTER TABLE public.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('graduate', 'cedec_admin', 'employer', 'super_admin'));

-- Direct catalog-type diagnostic check (run on clean baseline DB):
SELECT
  a.attname,
  pg_typeof(a.attgenerated) AS gen_type,
  pg_typeof(a.attidentity) AS ident_type,
  (a.attgenerated IS DISTINCT FROM ''::pg_catalog."char") AS gen_is_non_empty,
  (a.attidentity  IS DISTINCT FROM ''::pg_catalog."char") AS ident_is_non_empty
FROM pg_attribute a
WHERE a.attrelid = 'public.users'::regclass
  AND a.attname = 'role'
  AND a.attnum > 0
  AND NOT a.attisdropped;
-- Expected: gen_type = "char", ident_type = "char", gen_is_non_empty = false, ident_is_non_empty = false
```

---

## 10. Supabase Free-Tier Budget & Oct 30, 2026 Data API Compatibility

Verified against current official Supabase documentation:

| Resource | Supabase Free Plan Limit | Step 5B.2c / Future Step 5F Budget |
| --- | --- | --- |
| **PostgreSQL Database** | **500 MB** (enters read-only mode if exceeded) | Additive columns + 2 partial indexes add minimal overhead; `MAX_EXTENDED_PROFILE_PAYLOAD_BYTES` = **160 KB**, `MAX_PRIVATE_PROFILE_PAYLOAD_BYTES` = **32 KB** (well under Express 512 KB JSON limit). |
| **Backup & PITR** | **None** (manual `pg_dump` required) | Mandatory Section 4 backup procedure + blocker rule. |
| **Storage Quota** | **1 GB** total across project | Target compressed portrait size **100–200 KB** (`512×512 px` WebP/JPEG); raw upload ceiling **2 MB** (JPEG/PNG/WebP only; SVG blocked). |
| **Max File Upload** | **50 MB** per file | Application enforces **2 MB** maximum. |
| **Monthly Egress** | **5 GB uncached + 5 GB cached** | Private bucket (`public = false`) served via short-lived signed URLs (`300s` TTL) only when `show_photo = true`; zero demo uploads to Storage. |
| **Oct 30, 2026 Data API Breaking Change** | Automatic grants on new tables disabled globally | `migration_5b2_profile_foundation.sql` explicitly grants `SELECT, INSERT, UPDATE, DELETE` on `public.graduate_private_profiles` to `service_role` only, preventing `42501` backend errors while keeping `PUBLIC`/`anon`/`authenticated` completely blocked. |
