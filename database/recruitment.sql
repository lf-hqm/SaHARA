-- Apply once after Step 5B.2 and backup. No live execution by the application.
BEGIN;
ALTER TABLE public.employer_demands ADD COLUMN IF NOT EXISTS opportunity_type text,
  ADD COLUMN IF NOT EXISTS workplace_location text;
ALTER TABLE public.referrals ADD COLUMN IF NOT EXISTS demand_id text REFERENCES public.employer_demands(id);
CREATE INDEX recruitment_request_referrals ON public.referrals(demand_id) WHERE demand_id IS NOT NULL;
CREATE TABLE public.recruitment_jobs (
 id text PRIMARY KEY, company_id text NOT NULL REFERENCES public.companies(id),
 state text NOT NULL CHECK (state IN ('Draft','Published','Closed','Archived')),
 data jsonb NOT NULL CHECK (jsonb_typeof(data)='object' AND jsonb_typeof(data->'questions')='array'),
 version integer NOT NULL CHECK(version>0), updated_at timestamptz NOT NULL,
 UNIQUE(id,company_id)
);
CREATE INDEX recruitment_by_company ON public.recruitment_jobs(company_id,state);
CREATE TABLE public.recruitment_applications (
 id text PRIMARY KEY, graduate_id text NOT NULL REFERENCES public.graduate_profiles(id),
 company_id text NOT NULL, job_id text NOT NULL,
 FOREIGN KEY(job_id,company_id) REFERENCES public.recruitment_jobs(id,company_id),
 UNIQUE(job_id,graduate_id),
 state text NOT NULL CHECK(state IN ('Submitted','Under review','Shortlisted','Interview scheduled','Offered','Placed','Unsuccessful','Withdrawn')),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object' AND data ?& ARRAY['questions','answers','history','cv']),
 created_at timestamptz NOT NULL, updated_at timestamptz NOT NULL, version integer NOT NULL CHECK(version>0)
);
CREATE INDEX recruitment_by_candidate ON public.recruitment_applications(graduate_id);
CREATE INDEX recruitment_inbox ON public.recruitment_applications(company_id,state);
CREATE TABLE public.recruitment_referrals (
 id text PRIMARY KEY REFERENCES public.referrals(id) ON DELETE CASCADE,
 version integer NOT NULL CHECK(version>0), data jsonb NOT NULL CHECK(jsonb_typeof(data)='object')
);
CREATE TABLE public.recruitment_contacts (
 id text PRIMARY KEY REFERENCES public.companies(id) ON DELETE CASCADE,
 version integer NOT NULL CHECK(version>0), stage text NOT NULL CHECK(stage IN ('Initial enquiry','Informal relationship','Documentation pending'))
);
CREATE TABLE public.recruitment_saved (
 id text PRIMARY KEY, graduate_id text NOT NULL REFERENCES public.graduate_profiles(id) ON DELETE CASCADE,
 job_id text NOT NULL REFERENCES public.recruitment_jobs(id), saved boolean NOT NULL,
 version integer NOT NULL CHECK(version>0), UNIQUE(graduate_id,job_id)
);
-- Serialize submissions with publication changes and consent / company updates.
CREATE FUNCTION public.sahara_recruitment_guard() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  target_company text;
  target_graduate text;
BEGIN
 IF TG_TABLE_NAME='recruitment_applications' THEN
   PERFORM 1 FROM public.recruitment_jobs WHERE id=NEW.job_id AND company_id=NEW.company_id
    AND state='Published' AND version=(NEW.data->>'jobVersion')::int
    AND (data->>'deadline')::date >= (now() AT TIME ZONE 'Asia/Kuala_Lumpur')::date FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Advertisement changed' USING ERRCODE='23505'; END IF;
   target_company:=NEW.company_id; target_graduate:=NEW.graduate_id;
 ELSIF TG_TABLE_NAME='referrals' THEN
   IF NEW.demand_id IS NOT NULL THEN
     PERFORM 1 FROM public.employer_demands WHERE company_id=NEW.company_id AND id=NEW.demand_id
       AND trim(job_title)=trim(NEW.recommended_position) AND status<>'Fulfilled' FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Invalid hiring request' USING ERRCODE='23514'; END IF;
   END IF;
   -- Leave historic duplicates intact while preventing new ones.
   PERFORM pg_advisory_xact_lock(hashtextextended(NEW.company_id||'/'||NEW.graduate_id, 0));
   IF EXISTS (SELECT 1 FROM public.referrals WHERE graduate_id=NEW.graduate_id AND company_id=NEW.company_id
     AND lower(trim(recommended_position))=lower(trim(NEW.recommended_position))) THEN
     RAISE EXCEPTION 'Duplicate referral' USING ERRCODE='23505';
   END IF;
   target_company:=NEW.company_id; target_graduate:=NEW.graduate_id;
 ELSE
   IF NEW.data->>'cv' IS NULL THEN RETURN NEW; END IF;
   SELECT company_id,graduate_id INTO target_company,target_graduate FROM public.referrals
    WHERE id=NEW.id AND status NOT IN ('Placed','Declined') FOR SHARE;
 END IF;
 PERFORM 1 FROM public.companies WHERE id=target_company AND verification_status='verified'
   AND background_checked AND length(trim(loi_reference))>=4 AND lower(trim(loi_reference)) NOT IN ('auto','none','test','fake','placeholder') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Company no longer eligible' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM public.graduate_profiles WHERE id=target_graduate AND account_consent FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Consent required' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.sahara_recruitment_guard() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER guard_submission BEFORE INSERT ON public.recruitment_applications FOR EACH ROW EXECUTE FUNCTION public.sahara_recruitment_guard();
CREATE TRIGGER guard_referral BEFORE INSERT ON public.referrals FOR EACH ROW EXECUTE FUNCTION public.sahara_recruitment_guard();
CREATE TRIGGER guard_shared_cv BEFORE INSERT OR UPDATE ON public.recruitment_referrals FOR EACH ROW EXECUTE FUNCTION public.sahara_recruitment_guard();
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['recruitment_jobs','recruitment_applications','recruitment_contacts','recruitment_referrals','recruitment_saved'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated,service_role',t);
  EXECUTE format('GRANT SELECT,INSERT,UPDATE ON public.%I TO service_role',t);
 END LOOP;
END $$;
NOTIFY pgrst, 'reload schema';
COMMIT;
