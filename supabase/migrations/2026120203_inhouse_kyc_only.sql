-- Remove external KYC provider routing. Existing data remains for audit history,
-- but all new submissions and policy assignments use the in-house review route.

UPDATE public.platform_kyc_policies
SET provider_engine = 'internal-kyc', updated_at = NOW()
WHERE provider_engine IS DISTINCT FROM 'internal-kyc';

UPDATE public.kyc_submissions
SET provider_engine = 'internal-kyc'
WHERE provider_engine IS DISTINCT FROM 'internal-kyc';

CREATE OR REPLACE FUNCTION public.prevent_external_kyc_provider_routing()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'platform_kyc_policies' AND NEW.provider_engine IS DISTINCT FROM 'internal-kyc' THEN
    RAISE EXCEPTION 'Only in-house KYC provider routing is supported';
  END IF;
  IF TG_TABLE_NAME = 'kyc_submissions' AND NEW.provider_engine IS DISTINCT FROM 'internal-kyc' THEN
    RAISE EXCEPTION 'Only in-house KYC provider routing is supported';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_external_kyc_policy_routing ON public.platform_kyc_policies;
CREATE TRIGGER prevent_external_kyc_policy_routing
BEFORE INSERT OR UPDATE OF provider_engine ON public.platform_kyc_policies
FOR EACH ROW EXECUTE FUNCTION public.prevent_external_kyc_provider_routing();

DROP TRIGGER IF EXISTS prevent_external_kyc_submission_routing ON public.kyc_submissions;
CREATE TRIGGER prevent_external_kyc_submission_routing
BEFORE INSERT OR UPDATE OF provider_engine ON public.kyc_submissions
FOR EACH ROW EXECUTE FUNCTION public.prevent_external_kyc_provider_routing();
