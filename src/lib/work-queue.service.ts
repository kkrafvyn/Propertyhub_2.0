import { approvalCenterService } from "./approval-center.service";
import { exceptionCenterService } from "./exception-center.service";
import { agenticAIOrchestratorService } from "./agentic-ai-orchestrator.service";
import { supabase } from "./supabase";

const db = supabase as any;

export type WorkItemKind = "approval" | "exception" | "ai_pending" | "task" | "maintenance";

export interface WorkItem {
  id: string;
  kind: WorkItemKind;
  title: string;
  subtitle: string;
  urgency: "low" | "medium" | "high" | "critical";
  href: string;
  createdAt: string;
}

export const workQueueService = {
  async getMyWork(organizationId: string, userId?: string): Promise<WorkItem[]> {
    if (!userId) throw new Error("Sign in to load your assigned work");
    return this.getWorkQueue(organizationId, { userId, scope: "mine" });
  },

  async getOrgWork(organizationId: string): Promise<WorkItem[]> {
    return this.getWorkQueue(organizationId, { scope: "org" });
  },

  async getWorkQueue(
    organizationId: string,
    options: { userId?: string; scope?: "mine" | "org" } = {},
  ): Promise<WorkItem[]> {
    const scope = options.scope || "mine";
    if (!organizationId) throw new Error("Select an organization to load work");
    if (scope === "mine" && !options.userId) throw new Error("Sign in to load your assigned work");
    const items: WorkItem[] = [];

    const [approvals, exceptions] = await Promise.all([
      approvalCenterService.getPendingApprovals(organizationId),
      exceptionCenterService.getOperationalExceptions(organizationId),
    ]);

    for (const a of approvals) {
      items.push({
        id: `approval-${a.id}`,
        kind: "approval",
        title: a.title,
        subtitle: a.subtitle,
        urgency: a.urgency,
        href: "approval-center",
        createdAt: a.createdAt,
      });
    }

    for (const e of exceptions) {
      items.push({
        id: `exception-${e.id}`,
        kind: "exception",
        title: e.title,
        subtitle: e.description,
        urgency: e.severity === "critical" ? "critical" : e.severity === "warning" ? "high" : "low",
        href: "exception-center",
        createdAt: e.occurredAt,
      });
    }

    try {
      const ledger = await agenticAIOrchestratorService.getLedgerEntriesLive(organizationId);
      for (const entry of ledger.filter((l) => l.approvalStatus === "pending_approval")) {
        items.push({
          id: `ai-${entry.id}`,
          kind: "ai_pending",
          title: entry.actionType,
          subtitle: entry.reasoning,
          urgency: entry.riskLevel === "LEVEL_3" || entry.riskLevel === "LEVEL_2" ? "high" : "medium",
          href: "ai-command-center",
          createdAt: entry.createdAt,
        });
      }
    } catch {
      /* ledger optional */
    }

    let taskQuery = db
      .from("workspace_tasks")
      .select("id, title, status, due_at, created_at, assigned_to")
      .eq("organization_id", organizationId)
      .not("status", "in", '("done","cancelled","completed")')
      .order("created_at", { ascending: false })
      .limit(40);

    if (scope === "mine" && options.userId) {
      taskQuery = taskQuery.eq("assigned_to", options.userId);
    }

    const { data: tasks, error: taskError } = await taskQuery;
    if (taskError) throw taskError;
    for (const t of (tasks || []) as any[]) {
      items.push({
        id: `task-${t.id}`,
        kind: "task",
        title: t.title || "Open task",
        subtitle: t.due_at ? `Due ${new Date(t.due_at).toLocaleDateString()}` : t.status,
        urgency: t.due_at && Number.isFinite(Date.parse(t.due_at)) && Date.parse(t.due_at) < Date.now() ? "high" : "medium",
        href: "tasks",
        createdAt: t.created_at,
      });
    }

    const priority = { critical: 0, high: 1, medium: 2, low: 3 };
    items.sort((a, b) => priority[a.urgency] - priority[b.urgency] || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return items;
  },
};
