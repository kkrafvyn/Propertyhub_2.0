BEGIN;
CREATE TABLE public.growth_funnel_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 event_name text NOT NULL CHECK(event_name IN ('signup_completed','account_verified','workspace_setup_completed','enrollment_submitted','first_property_created','first_staff_invited','first_task_completed')),
 organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
 occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX growth_funnel_once ON public.growth_funnel_events(actor_id,event_name,coalesce(organization_id,'00000000-0000-0000-0000-000000000000'::uuid));
ALTER TABLE public.growth_funnel_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.growth_funnel_events FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.record_growth_event(p_event text,p_organization uuid DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT private.account_access_allowed() THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 IF p_event IS NULL OR p_event NOT IN ('signup_completed','account_verified','enrollment_submitted','workspace_setup_completed','first_property_created','first_staff_invited','first_task_completed') THEN RAISE EXCEPTION 'Unsupported growth event'; END IF;
 IF p_event IN ('signup_completed','account_verified','enrollment_submitted') AND p_organization IS NOT NULL THEN RAISE EXCEPTION 'Account event requires no organization'; END IF;
 IF p_event='account_verified' AND NOT EXISTS(SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Confirmed email required'; END IF;
 IF p_event='enrollment_submitted' AND NOT EXISTS(SELECT 1 FROM public.organization_enrollment_requests WHERE requester_user_id=auth.uid()) THEN RAISE EXCEPTION 'Enrollment required'; END IF;
 IF p_event IN ('workspace_setup_completed','first_property_created','first_staff_invited','first_task_completed') THEN
  IF p_organization IS NULL OR NOT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=p_organization AND user_id=auth.uid()) THEN RAISE EXCEPTION 'Organization access denied' USING ERRCODE='42501'; END IF;
  IF p_event='workspace_setup_completed' AND NOT EXISTS(SELECT 1 FROM public.organizations WHERE id=p_organization AND company_setup_completed) THEN RAISE EXCEPTION 'Completed workspace setup required'; END IF;
  IF p_event='first_property_created' AND NOT EXISTS(SELECT 1 FROM public.properties WHERE organization_id=p_organization) THEN RAISE EXCEPTION 'Property required'; END IF;
  IF p_event='first_staff_invited' AND NOT EXISTS(SELECT 1 FROM public.organization_invitations WHERE organization_id=p_organization) THEN RAISE EXCEPTION 'Invitation required'; END IF;
  IF p_event='first_task_completed' AND NOT EXISTS(SELECT 1 FROM public.workspace_tasks WHERE organization_id=p_organization AND status='completed') THEN RAISE EXCEPTION 'Completed task required'; END IF;
 END IF;
 INSERT INTO public.growth_funnel_events(actor_id,event_name,organization_id) VALUES(auth.uid(),p_event,p_organization) ON CONFLICT DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.record_growth_event(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_growth_event(text,uuid) TO authenticated;

CREATE FUNCTION public.admin_growth_funnel(p_since timestamptz DEFAULT now()-interval '30 days')
RETURNS TABLE(event_name text,unique_accounts bigint,unique_organizations bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT private.account_access_allowed() OR coalesce(auth.jwt()->>'aal','')<>'aal2' OR NOT EXISTS(SELECT 1 FROM public.users WHERE id=auth.uid() AND is_platform_admin) THEN RAISE EXCEPTION 'Owner access and MFA required' USING ERRCODE='42501'; END IF;
 IF p_since IS NULL OR p_since>now() THEN RAISE EXCEPTION 'Valid start date required'; END IF;
 RETURN QUERY SELECT e.event_name,count(DISTINCT e.actor_id),count(DISTINCT e.organization_id) FROM public.growth_funnel_events e WHERE e.occurred_at>=p_since GROUP BY e.event_name ORDER BY e.event_name;
END; $$;
REVOKE ALL ON FUNCTION public.admin_growth_funnel(timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_growth_funnel(timestamptz) TO authenticated;
COMMIT;
