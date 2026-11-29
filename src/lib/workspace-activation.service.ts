import { supabase } from "./supabase";
export type ActivationProgress = {
  property: boolean | null;
  team: boolean | null;
  task: boolean | null;
};
export const workspaceActivationService = {
  async load(
    organizationId: string,
    userId: string,
  ): Promise<ActivationProgress> {
    if (!organizationId || !userId) {
      throw new Error("Sign in to view workspace setup");
    }
    const now = new Date().toISOString();
    const [properties, members, invites, tasks] = await Promise.all([
      supabase.from("properties").select("id", { count: "exact", head: true })
        .eq("organization_id", organizationId),
      supabase.from("organization_members").select("id", {
        count: "exact",
        head: true,
      }).eq("organization_id", organizationId).neq("user_id", userId),
      supabase.from("organization_invitations").select("id", {
        count: "exact",
        head: true,
      }).eq("organization_id", organizationId).eq("status", "pending").gt(
        "expires_at",
        now,
      ),
      (supabase as any).from("workspace_tasks").select("id", {
        count: "exact",
        head: true,
      }).eq("organization_id", organizationId).in("status", [
        "done",
        "completed",
      ]),
    ]);
    const known = (
      result: { error: unknown; count: number | null },
    ): boolean | null =>
      result.error || result.count === null ? null : result.count > 0;
    const member = known(members), invite = known(invites);
    return {
      property: known(properties),
      team: member === true || invite === true
        ? true
        : member === null || invite === null
        ? null
        : false,
      task: known(tasks),
    };
  },
};
