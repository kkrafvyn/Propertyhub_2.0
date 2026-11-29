BEGIN;

ALTER TABLE public.growth_funnel_events DROP CONSTRAINT growth_funnel_events_event_name_check;
ALTER TABLE public.growth_funnel_events ADD CONSTRAINT growth_funnel_events_event_name_check
  CHECK (event_name IN ('signup_completed','account_verified','enrollment_submitted',
    'workspace_setup_completed','first_property_created','first_staff_invited','first_task_completed'));

CREATE OR REPLACE FUNCTION public.record_growth_event(p_event text,p_organization uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT private.account_access_allowed() THEN
    RAISE EXCEPTION 'Active account required' USING ERRCODE='42501';
  END IF;
  IF p_event IS NULL OR p_event NOT IN ('signup_completed','account_verified','enrollment_submitted',
    'workspace_setup_completed','first_property_created','first_staff_invited','first_task_completed') THEN
    RAISE EXCEPTION 'Unsupported growth event';
  END IF;
  IF p_event IN ('signup_completed','account_verified','enrollment_submitted') AND p_organization IS NOT NULL THEN
    RAISE EXCEPTION 'Account event requires no organization';
  END IF;
  IF p_event='account_verified' AND NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id=auth.uid() AND email_confirmed_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Confirmed email required'; END IF;
  IF p_event='enrollment_submitted' AND NOT EXISTS (
    SELECT 1 FROM public.organization_enrollment_requests WHERE requester_user_id=auth.uid()
  ) THEN RAISE EXCEPTION 'Enrollment required'; END IF;

  IF p_event IN ('workspace_setup_completed','first_property_created','first_staff_invited','first_task_completed') THEN
    IF p_organization IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.organization_members WHERE organization_id=p_organization AND user_id=auth.uid()
    ) THEN RAISE EXCEPTION 'Organization access denied' USING ERRCODE='42501'; END IF;
    IF p_event='workspace_setup_completed' AND NOT EXISTS (
      SELECT 1 FROM public.organizations WHERE id=p_organization AND company_setup_completed
    ) THEN RAISE EXCEPTION 'Completed workspace setup required'; END IF;
    IF p_event='first_property_created' AND NOT EXISTS (
      SELECT 1 FROM public.properties WHERE organization_id=p_organization
    ) THEN RAISE EXCEPTION 'Property required'; END IF;
    IF p_event='first_staff_invited' AND NOT EXISTS (
      SELECT 1 FROM public.organization_invitations
      WHERE organization_id=p_organization AND invited_by=auth.uid()
        AND (status='accepted' OR (status='pending' AND expires_at>now()))
    ) THEN RAISE EXCEPTION 'Active teammate invitation required'; END IF;
    IF p_event='first_task_completed' AND NOT EXISTS (
      SELECT 1 FROM public.workspace_tasks WHERE organization_id=p_organization
        AND status IN ('completed','done') AND completed_at IS NOT NULL
    ) THEN RAISE EXCEPTION 'Completed task required'; END IF;
  END IF;
  INSERT INTO public.growth_funnel_events(actor_id,event_name,organization_id)
    VALUES(auth.uid(),p_event,p_organization) ON CONFLICT DO NOTHING;
END; $$;
REVOKE ALL ON FUNCTION public.record_growth_event(text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_growth_event(text,uuid) TO authenticated;

COMMIT;
