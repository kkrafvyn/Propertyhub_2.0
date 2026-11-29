import { useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";

type Stage = { event_name: string; unique_accounts: number; unique_organizations: number };
const labels: Record<string, string> = {
  signup_completed: "Signup completed", account_verified: "Email verified",
  enrollment_submitted: "Enrollment submitted", workspace_setup_completed: "Workspace configured",
  first_property_created: "First property created",
  first_staff_invited: "First teammate invited", first_task_completed: "First task completed",
};
export function AdminGrowthOverview() {
  const [rows, setRows] = useState<Stage[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const [days, setDays] = useState(30);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError("");
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("admin_growth_funnel", { p_since: new Date(Date.now() - days * 86400000).toISOString() });
        if (error) throw error;
        if (!cancelled) setRows((data || []) as Stage[]);
      } catch { if (!cancelled) setError("Growth reporting is unavailable. Confirm the reporting migration is deployed and your two-factor session is active."); }
      finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [version, days]);
  return <Card className="space-y-4 p-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-semibold">Signup and activation</h2><div className="flex items-center gap-2"><label className="text-sm">Period <select className="min-h-10 rounded-lg border border-border bg-background px-2" value={days} onChange={event => setDays(Number(event.target.value))}>{[7,30,90].map(value => <option key={value} value={value}>Last {value} days</option>)}</select></label><Button variant="outline" size="sm" disabled={loading} onClick={() => setVersion(v => v + 1)}>Refresh growth</Button></div></div>
    <p className="text-sm text-muted-foreground">Distinct accounts reaching each stage among people who accept analytics. Counts reflect recorded milestones, not a single signup cohort or payment conversion. Returning accounts may verify during this period.</p>
    {loading ? <p role="status">Loading growth…</p> : error ? <p role="alert" className="text-sm text-destructive">{error}</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="py-2">Milestone</th><th>Accounts</th><th>Organizations</th></tr></thead><tbody>{Object.entries(labels).map(([event, label]) => { const row = rows.find(row => row.event_name === event); return <tr key={event} className="border-t border-border"><td className="py-2">{label}</td><td>{row?.unique_accounts || 0}</td><td>{row?.unique_organizations || 0}</td></tr>; })}</tbody></table></div>}
  </Card>;
}
