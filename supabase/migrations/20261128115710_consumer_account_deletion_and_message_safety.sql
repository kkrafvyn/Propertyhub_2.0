-- Self-service privacy deletion and marketplace message safety controls.
-- Profiles are anonymised before their Auth identity is soft-deleted so that
-- required transaction records can retain referential integrity without
-- retaining the person's account profile or sign-in.

CREATE OR REPLACE FUNCTION public.request_own_account_deletion()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_user_id UUID := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Sign in to delete your account' USING ERRCODE = '42501';
  END IF;

  PERFORM 1 FROM public.users WHERE id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account profile not found' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (SELECT 1 FROM public.organizations WHERE owner_id = v_user_id)
    OR EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = v_user_id AND role = 'owner') THEN
    RAISE EXCEPTION 'Transfer organization ownership before deleting this account' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.users
  SET email = NULL,
      full_name = NULL,
      phone = NULL,
      avatar_url = NULL,
      bio = NULL,
      banned = TRUE,
      is_platform_manager = FALSE,
      platform_console_grants = '{}',
      account_deletion_requested_at = COALESCE(account_deletion_requested_at, NOW()),
      updated_at = NOW()
  WHERE id = v_user_id;

  UPDATE public.organization_enrollment_requests
  SET status = 'withdrawn', updated_at = NOW()
  WHERE requester_user_id = v_user_id AND status = 'pending';

  INSERT INTO public.audit_logs(admin_id, action, target_type, target_id, details)
  VALUES (v_user_id, 'account_self_deletion_requested', 'user', v_user_id::TEXT,
    '{"profile_anonymized":true,"business_records_retained":true}'::JSONB);
END;
$$;

CREATE TABLE IF NOT EXISTS public.message_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  reporter_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 1000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(message_id, reporter_id)
);

ALTER TABLE public.message_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY message_reporter_can_create
  ON public.message_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.messages m
      WHERE m.id = message_id AND public.user_participates_in_conversation(m.conversation_id)
    )
  );
CREATE POLICY message_reporter_can_view_own
  ON public.message_reports FOR SELECT TO authenticated
  USING (reporter_id = auth.uid());

CREATE OR REPLACE FUNCTION public.can_send_conversation_message(p_conversation_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NOT NULL
    AND public.user_participates_in_conversation(p_conversation_id)
    AND NOT EXISTS (
      SELECT 1
      FROM public.conversation_participants recipient
      JOIN public.blocked_users block_record
        ON (block_record.blocker_id = recipient.user_id AND block_record.blocked_id = auth.uid())
        OR (block_record.blocker_id = auth.uid() AND block_record.blocked_id = recipient.user_id)
      WHERE recipient.conversation_id = p_conversation_id
        AND recipient.user_id <> auth.uid()
    );
$$;

DROP POLICY IF EXISTS "participants can insert messages" ON public.messages;
CREATE POLICY "participants can insert messages"
  ON public.messages FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid() AND public.can_send_conversation_message(conversation_id));

REVOKE ALL ON FUNCTION public.request_own_account_deletion(), public.can_send_conversation_message(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_own_account_deletion(), public.can_send_conversation_message(UUID) TO authenticated;

NOTIFY pgrst, 'reload schema';
