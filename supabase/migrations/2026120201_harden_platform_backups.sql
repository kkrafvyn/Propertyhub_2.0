-- Require MFA/AAL2 for backup jobs and backup Storage objects.
DROP POLICY IF EXISTS "Platform admins manage backup jobs" ON public.platform_backup_jobs;
CREATE POLICY "Platform admins manage backup jobs"
ON public.platform_backup_jobs FOR ALL
TO authenticated
USING (
  coalesce(auth.jwt()->>'aal', '') = 'aal2'
  AND (
    public.is_platform_admin()
    OR 'settings' = ANY(
      COALESCE((SELECT platform_console_grants FROM public.users WHERE id = auth.uid()), '{}'::TEXT[])
    )
  )
)
WITH CHECK (
  coalesce(auth.jwt()->>'aal', '') = 'aal2'
  AND (
    public.is_platform_admin()
    OR 'settings' = ANY(
      COALESCE((SELECT platform_console_grants FROM public.users WHERE id = auth.uid()), '{}'::TEXT[])
    )
  )
);

DROP POLICY IF EXISTS "Platform admins read platform backups" ON storage.objects;
CREATE POLICY "Platform admins read platform backups"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'platform-backups'
  AND coalesce(auth.jwt()->>'aal', '') = 'aal2'
  AND (
    public.is_platform_admin()
    OR 'settings' = ANY(
      COALESCE((SELECT platform_console_grants FROM public.users WHERE id = auth.uid()), '{}'::TEXT[])
    )
  )
);

REVOKE ALL ON FUNCTION public.list_public_base_tables() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_public_base_tables() TO service_role;
