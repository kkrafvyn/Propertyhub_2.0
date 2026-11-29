import { useEffect, useState } from "react";
import { Link } from "react-router";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "../ui/Button";
import {
  type ActivationProgress,
  workspaceActivationService,
} from "../../../lib/workspace-activation.service";

export function WorkspaceActivationChecklist(
  { organizationId, userId, basePath, setupComplete }: {
    organizationId: string;
    userId: string;
    basePath: string;
    setupComplete: boolean;
  },
) {
  const [progress, setProgress] = useState<ActivationProgress | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setProgress(null);
    setError(false);
    void workspaceActivationService.load(organizationId, userId).then(
      (value) => {
        if (active) setProgress(value);
      },
    ).catch(() => {
      if (active) setError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [organizationId, userId, version]);
  const steps = [
    {
      label: "Set up your organization",
      href: "company-setup",
      done: setupComplete,
    },
    {
      label: "Add your first property",
      href: "property-360",
      done: progress?.property ?? null,
    },
    { label: "Invite a teammate", href: "team", done: progress?.team ?? null },
    {
      label: "Complete a real task",
      href: "tasks",
      done: progress?.task ?? null,
    },
  ];
  const completed = steps.filter((step) => step.done === true).length;
  if (!loading && !error && completed === steps.length) return null;
  return (
    <section
      aria-label="Workspace setup checklist"
      className="mb-6 rounded-2xl border border-surface-border bg-surface p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Get your workspace working</h2>
          <p className="text-sm text-ink-secondary">
            {loading
              ? "Checking your setup…"
              : `${completed} of ${steps.length} steps complete. Pick up where you left off.`}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => setVersion((v) => v + 1)}
        >
          Refresh setup
        </Button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          Setup progress could not be checked. Your work is saved; try
          refreshing.
        </p>
      )}
      {!loading && (
        <ol className="mt-4 grid gap-3 sm:grid-cols-2">
          {steps.map((step, index) => (
            <li key={step.href}>
              <Link
                to={`${basePath}/${step.href}`}
                className="flex min-h-12 items-center gap-3 rounded-xl border border-surface-border p-3 text-sm hover:bg-surface-alt focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              >
                {step.done === true
                  ? (
                    <CheckCircle2
                      className="h-5 w-5 shrink-0 text-primary"
                      aria-label="Complete"
                    />
                  )
                  : (
                    <span className="text-ink-muted" aria-hidden="true">
                      {index + 1}
                    </span>
                  )}
                <span className="flex-1">
                  {step.label}
                  {step.done === null && (
                    <span className="block text-xs text-ink-muted">
                      Progress unavailable
                    </span>
                  )}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
