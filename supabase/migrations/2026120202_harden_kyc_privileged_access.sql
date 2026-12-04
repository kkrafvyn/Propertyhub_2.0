-- Enforce MFA for privileged KYC reads and private document access.
DROP POLICY IF EXISTS "Trust staff read kyc submissions" ON public.kyc_submissions;
CREATE POLICY "Trust staff read kyc submissions"
ON public.kyc_submissions FOR SELECT TO authenticated
USING (
  coalesce(auth.jwt()->>'aal', '') = 'aal2'
  AND (public.is_platform_admin() OR public.has_platform_console_grant('trust'))
);

DROP POLICY IF EXISTS "Platform admins read KYC documents" ON storage.objects;
CREATE POLICY "Platform admins read KYC documents"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'kyc-documents'
  AND coalesce(auth.jwt()->>'aal', '') = 'aal2'
  AND public.is_platform_admin()
);
