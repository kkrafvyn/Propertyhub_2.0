-- WhatsApp Cloud delivery remains disabled until Meta approval and live credentials are complete.
INSERT INTO public.platform_settings (key, value, description)
VALUES (
  'feature_whatsapp_enabled',
  'false',
  'Enable WhatsApp automation and outbound messaging only after Meta approval'
)
ON CONFLICT (key) DO UPDATE
SET value = EXCLUDED.value,
    description = EXCLUDED.description,
    updated_at = now();
