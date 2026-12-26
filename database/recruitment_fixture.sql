-- Local disposable PostgreSQL test only. No persistent changes.
BEGIN;
INSERT INTO public.users(id,email,full_name,role,password_hash) VALUES('qa-s','qa@example.test','Sample','graduate','fixture');
INSERT INTO public.companies(id,name,industry_sector,location,contact_person,contact_email,verification_status,background_checked,loi_reference)
VALUES('qa-c','Sample team','TVET','Sabah','QA','team@example.test','verified',true,'QA-LOI');
INSERT INTO public.graduate_profiles(id,user_id,email,full_name,account_consent) VALUES('qa-g','qa-s','qa@example.test','Sample',true);
INSERT INTO public.recruitment_jobs(id,company_id,state,data,version,updated_at) VALUES('qa-j','qa-c','Published','{"deadline":"2099-01-01","questions":[]}',1,now());
INSERT INTO public.recruitment_applications(id,graduate_id,company_id,job_id,state,data,created_at,updated_at,version)
VALUES('qa-a','qa-g','qa-c','qa-j','Submitted','{"jobVersion":1,"questions":[],"answers":{},"history":[],"cv":{}}',now(),now(),1);
INSERT INTO public.employer_demands(id,company_id,company_name,job_title,required_qualification,expected_intake_date)
VALUES('qa-d','qa-c','Sample team','Sample role','TVET','2099-01-01');
INSERT INTO public.referrals(id,graduate_id,company_id,recommended_position,referred_by,demand_id) VALUES('qa-r','qa-g','qa-c','Sample role','Officer','qa-d');
INSERT INTO public.recruitment_referrals(id,version,data) VALUES('qa-r',1,'{"cv":{}}');
DO $$
BEGIN
 BEGIN
  INSERT INTO public.referrals(id,graduate_id,company_id,recommended_position,referred_by) VALUES('qa-other','qa-g','qa-c','  Sample ROLE  ','Officer');
  RAISE EXCEPTION 'Duplicate referral accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO public.recruitment_applications SELECT 'qa-other',graduate_id,company_id,job_id,state,data,created_at,updated_at,version FROM public.recruitment_applications WHERE id='qa-a';
  RAISE EXCEPTION 'Duplicate application accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 UPDATE public.graduate_profiles SET account_consent=false WHERE id='qa-g';
 BEGIN
  UPDATE public.recruitment_referrals SET data='{"cv":{"full_name":"Sample"}}' WHERE id='qa-r';
  RAISE EXCEPTION 'Consent check failed';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE public.recruitment_referrals SET data='{"cv":null}' WHERE id='qa-r';
END $$;
ROLLBACK;
