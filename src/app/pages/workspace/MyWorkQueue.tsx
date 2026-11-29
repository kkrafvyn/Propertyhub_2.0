import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Loader2, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Card } from "../../components/ui/Card";
import { Badge } from "../../components/ui/badge";
import { Button } from "../../components/ui/Button";
import { workQueueService, type WorkItem } from "../../../lib/work-queue.service";
import { orgActivityService } from "../../../lib/org-activity.service";
import { useAuth } from "../../context/AuthContext";
import type { MemberRole } from "../../../lib/workspace";
import { OperationalQueryState, WorkspacePageShell } from "../../components/ux";

export function MyWorkQueue({
  organizationId,
  currentRole,
}: {
  organizationId?: string;
  currentRole?: MemberRole | null;
}) {
  const { user } = useAuth();
  const { organizationSlug } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const priorities = { urgent: "critical", attention: "high", pending: "medium", scheduled: "low" } as const;
  const priorityKey = searchParams.get("priority") || "";
  const priority = priorities[priorityKey as keyof typeof priorities];
  const isExecutive = orgActivityService.isExecutiveRole(currentRole);
  const [scope, setScope] = useState<"org" | "mine">(isExecutive ? "org" : "mine");
  const [items, setItems] = useState<WorkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const effectiveScope = isExecutive ? scope : "mine";

  useEffect(() => {
    setScope(isExecutive ? "org" : "mine");
  }, [isExecutive]);

  useEffect(() => {
    let active = true;
    setItems([]);
    setLoadError(null);
    if (!organizationId) {
      setLoadError("Select an organization to load work.");
      setLoading(false);
      return;
    }
    setLoading(true);
    const request = effectiveScope === "org"
      ? workQueueService.getOrgWork(organizationId)
      : workQueueService.getMyWork(organizationId, user?.id);
    void request.then(rows => { if (active) setItems(rows); }).catch(error => {
      if (!active) return;
      const message = error instanceof Error ? error.message : "Unable to load work queue.";
      setLoadError(message);
      toast.error(message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [organizationId, user?.id, effectiveScope, refreshVersion]);

  const open = (item: WorkItem) => {
    if (organizationSlug) navigate(`/workspace/${organizationSlug}/${item.href}`);
  };

  const visibleItems = priority ? items.filter(item => item.urgency === priority) : items;
  const title = effectiveScope === "org" ? "Team work" : "My work";
  const description =
    effectiveScope === "org"
      ? "Organization-wide approvals, exceptions, AI decisions, and open tasks."
      : "Unified queue of pending approvals, exceptions, AI decisions, and assigned tasks.";

  const queryPhase = loadError
    ? "error"
    : loading
      ? "loading"
      : items.length === 0
        ? "empty"
        : "ready";

  return (
    <WorkspacePageShell
      title={title}
      description={description}
      actions={
        isExecutive ? (
          <div className="flex gap-2">
            <Button
              size="sm"
              variant={scope === "org" ? "default" : "outline"}
              onClick={() => setScope("org")}
            >
              All team
            </Button>
            <Button
              size="sm"
              variant={scope === "mine" ? "default" : "outline"}
              onClick={() => setScope("mine")}
            >
              Assigned to me
            </Button>
          </div>
        ) : null
      }
    >
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Work priority">
        {[["", "All work"], ["urgent", "Urgent"], ["attention", "Needs attention"], ["pending", "Needs review"], ["scheduled", "Routine"]].map(([value, label]) => <Button key={value} size="sm" variant={(priority ? priorityKey : "") === value ? "default" : "outline"} aria-pressed={(priority ? priorityKey : "") === value} onClick={() => { const next = new URLSearchParams(searchParams); if (value) next.set("priority", value); else next.delete("priority"); setSearchParams(next, { replace: true }); }}>{label}</Button>)}
      </div>
      <OperationalQueryState
        phase={queryPhase}
        errorMessage={loadError ?? undefined}
        onRetry={() => setRefreshVersion(value => value + 1)}
        loadingFallback={
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-12 justify-center">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading queue…
          </div>
        }
        emptyIcon={Inbox}
        emptyTitle="Nothing in this queue right now"
        emptyDescription="Pending approvals, exceptions, and assigned tasks will appear here."
      >
        <div className="space-y-2">
          {items.length > 0 && visibleItems.length === 0 && <p role="status" className="rounded-xl border border-surface-border p-6 text-sm text-ink-secondary">No items at this priority. Choose All work to see the rest of your queue.</p>}
          {visibleItems.map((item) => (
            <button
              key={item.id}
              onClick={() => open(item)}
              className="workspace-work-item w-full text-left rounded-xl border border-border bg-card p-4 hover:bg-muted/40"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm">{item.title}</span>
                <Badge variant="outline" className="capitalize">
                  {item.kind.replace(/_/g, " ")} · {item.urgency}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.subtitle}</p>
            </button>
          ))}
        </div>
      </OperationalQueryState>
    </WorkspacePageShell>
  );
}
