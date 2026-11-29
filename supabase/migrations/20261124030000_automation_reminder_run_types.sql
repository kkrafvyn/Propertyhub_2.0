BEGIN;
-- The dispatcher already records both reminder runs. Keep the audit constraint aligned.
ALTER TABLE public.automation_runs DROP CONSTRAINT automation_runs_run_type_check;
ALTER TABLE public.automation_runs ADD CONSTRAINT automation_runs_run_type_check CHECK (
  run_type IN ('saved_search_alerts','follow_up_reminders','stale_pipeline','viewing_reminders',
    'rent_reminders','lease_esign_reminders','market_analytics_snapshot')
);
COMMIT;
