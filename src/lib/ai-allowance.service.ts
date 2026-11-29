import { supabase } from "./supabase";

export interface AiAllowance {
  daily_limit: number;
  used: number;
  remaining: number;
  paused: boolean;
  resets_at: string;
}

export const aiAllowanceService = {
  async load(organizationId: string): Promise<AiAllowance> {
    if (!organizationId) {
      throw new Error("Select an organization to check AI usage.");
    }
    const { data, error } = await supabase.rpc("workspace_ai_allowance", {
      p_organization: organizationId,
    });
    if (error) throw error;
    const row = data?.[0] as AiAllowance | undefined;
    if (
      !row ||
      ![row.daily_limit, row.used, row.remaining].every((value) =>
        Number.isSafeInteger(value) && value >= 0
      ) ||
      typeof row.paused !== "boolean" ||
      !Number.isFinite(Date.parse(row.resets_at))
    ) {
      throw new Error("AI usage is unavailable.");
    }
    return row;
  },
};
