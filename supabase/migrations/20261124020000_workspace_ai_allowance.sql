BEGIN;

-- Expose aggregate Assistant usage to its organization without exposing request records.
CREATE FUNCTION public.workspace_ai_allowance(p_organization uuid)
RETURNS TABLE(daily_limit integer,used integer,remaining integer,paused boolean,resets_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
  v_limit integer;
  v_used integer;
  v_enabled boolean;
  v_paused boolean;
  v_day date := (now() AT TIME ZONE 'UTC')::date;
BEGIN
  IF auth.uid() IS NULL OR NOT private.account_access_allowed() OR NOT EXISTS (
    SELECT 1 FROM public.organization_members WHERE organization_id=p_organization AND user_id=auth.uid()
  ) THEN RAISE EXCEPTION 'Organization AI access denied' USING ERRCODE='42501'; END IF;

  SELECT c.daily_action_budget,c.enabled INTO v_limit,v_enabled
    FROM public.ai_agent_controls c WHERE c.organization_id=p_organization AND c.agent_name='Assistant';
  v_limit := coalesce(v_limit,100);
  v_paused := NOT coalesce(v_enabled,true) OR EXISTS (
    SELECT 1 FROM public.ai_org_controls c WHERE c.organization_id=p_organization AND NOT c.globally_enabled
  );
  SELECT u.action_count INTO v_used FROM public.ai_daily_usage u
    WHERE u.organization_id=p_organization AND u.agent_name='Assistant' AND u.usage_day=v_day;
  v_used := coalesce(v_used,0);
  RETURN QUERY SELECT v_limit,v_used,greatest(v_limit-v_used,0),v_paused,
    ((v_day+1)::timestamp AT TIME ZONE 'UTC');
END; $$;
REVOKE ALL ON FUNCTION public.workspace_ai_allowance(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.workspace_ai_allowance(uuid) TO authenticated;

COMMIT;
