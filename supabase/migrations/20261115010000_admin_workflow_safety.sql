BEGIN;

CREATE OR REPLACE FUNCTION public.customer_create_support_case(p_subject text,p_message text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT private.account_access_allowed() THEN RAISE EXCEPTION 'Sign in to contact support'; END IF;
 IF length(trim(coalesce(p_subject,''))) NOT BETWEEN 3 AND 200 OR length(trim(coalesce(p_message,''))) NOT BETWEEN 10 AND 4000 THEN RAISE EXCEPTION 'Add a subject and detailed message'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('support:'||auth.uid()::text,0));
 IF (SELECT count(*) FROM public.platform_support_cases WHERE account_id=auth.uid() AND created_at>now()-interval '1 hour')>=5 THEN RAISE EXCEPTION 'Please wait before creating another case'; END IF;
 INSERT INTO public.platform_support_cases(subject,category,account_id,created_by) VALUES(trim(p_subject),'support',auth.uid(),auth.uid()) RETURNING id INTO v_id;
 INSERT INTO public.platform_support_messages(case_id,author_id,content) VALUES(v_id,auth.uid(),trim(p_message));
 RETURN v_id;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_claim_account_recovery(p_case uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_row public.platform_account_recoveries%ROWTYPE; v_factors uuid[];
BEGIN
 PERFORM private.require_admin_upgrade_access('support');
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=auth.uid() AND is_platform_admin) THEN RAISE EXCEPTION 'Platform owner required'; END IF;
 SELECT * INTO v_row FROM public.platform_account_recoveries WHERE case_id=p_case FOR UPDATE;
 IF NOT FOUND OR v_row.state<>'approved' OR v_row.ready_at>now() OR v_row.account_id=auth.uid() THEN RAISE EXCEPTION 'Recovery is unavailable, already started, or still in its waiting period'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=v_row.account_id AND NOT coalesce(banned,false) AND account_deletion_requested_at IS NULL) THEN RAISE EXCEPTION 'Account is not eligible for recovery'; END IF;
 IF EXISTS(SELECT 1 FROM public.platform_support_cases WHERE id=p_case AND status='resolved') THEN RAISE EXCEPTION 'Recovery case was closed'; END IF;
 SELECT coalesce(array_agg(id ORDER BY id),'{}'::uuid[]) INTO v_factors FROM auth.mfa_factors WHERE user_id=v_row.account_id;
 IF v_factors<>v_row.factor_ids THEN RAISE EXCEPTION 'Authenticators changed after approval. A new review is required.'; END IF;
 UPDATE public.platform_account_recoveries SET state='processing' WHERE case_id=p_case;
 INSERT INTO public.platform_support_case_events(case_id,actor_id,note) VALUES(p_case,auth.uid(),'Owner started approved account recovery.');
 RETURN v_row.account_id;
END; $$;

DROP INDEX IF EXISTS public.platform_support_active_source;
CREATE UNIQUE INDEX platform_support_active_source ON public.platform_support_cases(category,source_ledger,source_id) WHERE source_id IS NOT NULL AND status<>'resolved';

COMMIT;
