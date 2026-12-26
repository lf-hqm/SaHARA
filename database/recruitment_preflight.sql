-- Read only. Expect every required object and no incompatible key types.
SELECT name, to_regclass('public.'||name) AS existing_table
FROM unnest(ARRAY['graduate_profiles','companies','referrals','employer_demands','users']) AS name;
SELECT table_name,column_name,data_type FROM information_schema.columns
WHERE table_schema='public' AND table_name IN ('graduate_profiles','companies','referrals','employer_demands')
AND column_name IN ('id','account_consent','academic_stage','opportunity_preference','company_id','graduate_id','verification_status','loi_reference','background_checked','opportunity_type','workplace_location','demand_id')
ORDER BY 1,2;
SELECT count(*) AS legacy_duplicate_groups FROM (
 SELECT 1 FROM public.referrals GROUP BY company_id,graduate_id,lower(trim(recommended_position)) HAVING count(*)>1
) AS d;
SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE 'recruitment_%';
SELECT rolname FROM pg_roles WHERE rolname IN ('service_role','anon','authenticated');
