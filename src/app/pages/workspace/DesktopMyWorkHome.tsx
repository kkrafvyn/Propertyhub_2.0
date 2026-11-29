import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Loader2,
  Sparkles,
} from "lucide-react";
import { DashboardStatsSkeleton, ErrorState, ListSkeleton } from "../../components/ux";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Badge } from "../../components/ui/badge";
import { workQueueService, type WorkItem } from "../../../lib/work-queue.service";
import { orgActivityService } from "../../../lib/org-activity.service";
import { useAuth } from "../../context/AuthContext";
import type { Database } from "../../../lib/database.types";
import type { MemberRole } from "../../../lib/workspace";

type Organization = Database["public"]["Tables"]["organizations"]["Row"];

interface DesktopMyWorkHomeProps {
  organization: Organization;
  workspaceBasePath: string;
  currentRole?: MemberRole | null;
}

function urgencyBucket(urgency: WorkItem["urgency"]) {
  if (urgency === "critical") return "urgent";
  if (urgency === "high") return "attention";
  if (urgency === "medium") return "pending";
  return "scheduled";
}

export function DesktopMyWorkHome({
  organization,
  workspaceBasePath,
  currentRole,
}: DesktopMyWorkHomeProps) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isExecutive = orgActivityService.isExecutiveRole(currentRole);
  const [items, setItems] = useState<WorkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    const load = isExecutive
      ? workQueueService.getOrgWork(organization.id)
      : workQueueService.getMyWork(organization.id, user?.id);
    void load
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch(() => {
        if (active) setLoadError("We couldn’t load your work queue. Your records have not been changed.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [organization.id, user?.id, isExecutive, reload]);

  const counts = useMemo(() => {
    const buckets = { urgent: 0, attention: 0, pending: 0, scheduled: 0 };
    for (const item of items) {
      buckets[urgencyBucket(item.urgency)] += 1;
    }
    return buckets;
  }, [items]);

  const briefing = useMemo(() => {
    const lines: string[] = [];
    const approvals = items.filter((i) => i.kind === "approval").length;
    const exceptions = items.filter((i) => i.kind === "exception").length;
    const aiPending = items.filter((i) => i.kind === "ai_pending").length;
    const maintenance = items.filter((i) => i.kind === "maintenance").length;

    if (exceptions > 0) {
      lines.push(`${exceptions} operational exception${exceptions === 1 ? "" : "s"} need review.`);
    }
    if (approvals > 0) {
      lines.push(`${approvals} approval${approvals === 1 ? "" : "s"} waiting in your queue.`);
    }
    if (aiPending > 0) {
      lines.push(`${aiPending} AI action${aiPending === 1 ? "" : "s"} pending your decision.`);
    }
    if (maintenance > 0) {
      lines.push(`${maintenance} maintenance item${maintenance === 1 ? "" : "s"} need attention.`);
    }
    if (lines.length === 0) {
      lines.push("Your queue is clear. Review operations or check AI recommendations.");
    }
    return lines.slice(0, 4);
  }, [items]);

  const openItem = (item: WorkItem) => {
    navigate(`${workspaceBasePath}/${item.href}`);
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
          BaytMiftah Desktop · {organization.name}
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">What needs your attention?</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Start with urgent items, pick up open work, or jump to a workspace tool.
        </p>
      </div>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">Today</h2>
        {loadError ? <ErrorState message={loadError} onRetry={() => setReload(value => value + 1)} /> : loading ? <DashboardStatsSkeleton /> : <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {([
            ["urgent", "Urgent", "text-destructive"],
            ["attention", "Needs attention", "text-primary"],
            ["pending", "Needs review", "text-ink"],
            ["scheduled", "Routine", "text-ink"],
          ] as const).map(([key, label, tone]) => <Link key={key} to={`${workspaceBasePath}/my-work?priority=${key}`} className="workspace-work-item rounded-2xl">
            <Card className="h-full p-4 hover:border-primary/40">
              <p className={`text-3xl font-semibold tabular-nums ${tone}`}>{counts[key]}</p>
              <p className="mt-1 text-sm text-ink-secondary">{label}</p>
              <p className="mt-4 flex items-center justify-between border-t border-surface-border pt-3 text-xs font-medium text-primary">Review items<ArrowRight className="h-4 w-4" aria-hidden="true" /></p>
            </Card>
          </Link>)}
        </div>}
      </section>

      <section className="grid lg:grid-cols-2 gap-6">
        <Card className="p-5">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="h-4 w-4 text-amber-500" />
            <h2 className="font-semibold">Queue briefing</h2>
          </div>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {(loading ? ["Loading your queue summary…"] : loadError ? ["Queue summary is unavailable. Retry loading your work above."] : briefing).map((line) => (
              <li key={line} className="flex items-start gap-2">
                <Bot className="h-4 w-4 shrink-0 mt-0.5 text-emerald-500" />
                <span>{line}</span>
              </li>
            ))}
          </ul>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => navigate(`${workspaceBasePath}/ai-command-center`)}
          >
            Open AI Command Center
            <ArrowRight className="h-3.5 w-3.5 ml-1" />
          </Button>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold mb-4">Quick access</h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              { label: "Operations", slug: "property-360" },
              { label: "Finance", slug: "finance" },
              { label: "Maintenance", slug: "maintenance" },
              { label: "Approvals", slug: "approval-center" },
            ].map((link) => (
              <Link
                key={link.slug}
                to={`${workspaceBasePath}/${link.slug}`}
                className="workspace-work-item flex min-h-11 items-center rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted/50 transition-colors"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </Card>
      </section>

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Continue work
          </h2>
          <Link to={`${workspaceBasePath}/my-work`} className="text-xs text-emerald-600 hover:underline">
            Full queue
          </Link>
        </div>

        {loadError ? null : loading ? (
          <ListSkeleton rows={3} />
        ) : items.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            <CheckCircle2 className="h-8 w-8 mx-auto mb-2 text-emerald-500 opacity-80" />
            Nothing urgent right now. Use the workspace rail to manage operations, finance, or CRM.
          </Card>
        ) : (
          <div className="space-y-2">
            {items.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItem(item)}
                className="workspace-work-item w-full text-left rounded-xl border border-border bg-card p-4 hover:bg-muted/40 transition-colors"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.urgency === "critical" || item.urgency === "high" ? (
                      <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                    ) : (
                      <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="font-medium text-sm line-clamp-2">{item.title}</span>
                  </div>
                  <Badge variant="outline" className="capitalize shrink-0">
                    {item.urgency === "critical" ? "Urgent · " : item.urgency === "high" ? "Attention · " : ""}{item.kind.replace(/_/g, " ")}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2 pl-6">{item.subtitle}</p>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
