-- Read only. Require five rows with all checks true, three columns, three triggers.
SELECT c.relname,c.relrowsecurity AS rls,
 NOT has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') AND
 NOT has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') AS clients_blocked,
 has_table_privilege('service_role',c.oid,'SELECT') AND has_table_privilege('service_role',c.oid,'INSERT')
 AND has_table_privilege('service_role',c.oid,'UPDATE') AND NOT has_table_privilege('service_role',c.oid,'DELETE') AS server_access
 FROM pg_class c WHERE c.relnamespace='public'::regnamespace AND relkind='r' AND relname LIKE 'recruitment_%';
SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND ((table_name='employer_demands'
 AND column_name IN ('opportunity_type','workplace_location')) OR (table_name='referrals' AND column_name='demand_id'));
SELECT tgname,tgenabled FROM pg_trigger WHERE tgfoid='public.sahara_recruitment_guard()'::regprocedure;
