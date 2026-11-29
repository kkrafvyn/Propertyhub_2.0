import { useEffect, useState } from "react";
import {
  type AiAllowance,
  aiAllowanceService,
} from "../../../lib/ai-allowance.service";

export function WorkspaceAiAllowance(
  { organizationId, refreshVersion = 0 }: {
    organizationId: string;
    refreshVersion?: number;
  },
) {
  const [allowance, setAllowance] = useState<AiAllowance | null>(null);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setAllowance(null);
    setError(false);
    void aiAllowanceService.load(organizationId).then((row) => {
      if (active) setAllowance(row);
    }).catch(() => {
      if (active) setError(true);
    });
    return () => {
      active = false;
    };
  }, [organizationId, refreshVersion, version]);

  return (
    <section
      aria-label="Organization AI usage"
      className="border-b border-border bg-muted/30 px-4 py-3 text-xs"
    >
      {error
        ? (
          <p role="status">
            AI usage is unavailable.{" "}
            <button
              type="button"
              className="min-h-8 px-1 text-primary underline"
              onClick={() => setVersion((value) => value + 1)}
            >
              Retry usage
            </button>
          </p>
        )
        : !allowance
        ? <p role="status">Checking AI usage…</p>
        : (
          <>
            <p role="status" className="font-medium">
              {allowance.paused
              ? "The Assistant is paused for your organization."
                : allowance.remaining === 0
              ? "Your organization’s daily Assistant limit has been reached."
              : `${allowance.remaining} of ${allowance.daily_limit} Assistant actions remaining today`}
            </p>
            <p className="mt-1 text-muted-foreground">
              Shared by your team. Attempts count even if a response fails.
              Resets at {new Date(allowance.resets_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "UTC",
              })} UTC.
            </p>
            <button
              type="button"
              className="mt-1 min-h-8 text-primary underline"
              onClick={() => setVersion((value) => value + 1)}
            >
              Refresh AI usage
            </button>
          </>
        )}
    </section>
  );
}
