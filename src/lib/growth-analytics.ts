import { supabase } from "./supabase";
import { COOKIE_CONSENT_KEY } from "./legal-config";

export type GrowthEvent = "signup_completed" | "account_verified" | "enrollment_submitted" | "workspace_setup_completed" | "first_property_created" | "first_staff_invited" | "first_task_completed";
type PendingEvent = { event: GrowthEvent; userId: string; organizationId: string | null; queuedAt: number };
const KEY = "bm_growth_pending_v1";
let flushing = false;

export function growthConsentAllowed() {
  try { return JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY) || "null")?.analytics === true; }
  catch { return false; }
}
function pendingEvents(): PendingEvent[] {
  try {
    const rows = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.queuedAt === "number" && Date.now() - row.queuedAt < 7 * 86400000).slice(-20) : [];
  } catch { return []; }
}
function save(rows: PendingEvent[]) { try { localStorage.setItem(KEY, JSON.stringify(rows.slice(-20))); } catch { /* Analytics must never interrupt the workflow. */ } }

export const growthAnalytics = {
  async track(event: GrowthEvent, organizationId: string | null = null, signedUpUserId?: string) {
    try {
      if (!growthConsentAllowed()) { save([]); return; }
      const { data } = await supabase.auth.getSession();
      const userId = signedUpUserId || data.session?.user.id;
      if (!userId) return;
      const rows = pendingEvents();
      if (!rows.some(row => row.event === event && row.userId === userId && row.organizationId === organizationId)) {
        rows.push({event, userId, organizationId, queuedAt:Date.now()}); save(rows);
      }
      await this.flush();
    } catch { /* Analytics is best effort; pending events can retry after sign-in. */ }
  },
  async flush() {
    if (flushing) return;
    flushing = true;
    try {
      if (!growthConsentAllowed()) { save([]); return; }
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) return;
      for (const row of pendingEvents().filter(row => row.userId === userId)) {
        if (!growthConsentAllowed()) { save([]); return; }
        const { error } = await supabase.rpc("record_growth_event", {p_event:row.event,p_organization:row.organizationId});
        if (error) continue;
        save(pendingEvents().filter(current => !(current.event === row.event && current.userId === row.userId && current.organizationId === row.organizationId)));
      }
    } catch { /* Retry on the next session/consent event. */ }
    finally { flushing = false; }
  },
};
