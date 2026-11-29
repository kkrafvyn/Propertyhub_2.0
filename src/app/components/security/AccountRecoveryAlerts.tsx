import { useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase";
import { Card } from "../ui/Card";
import { Button } from "../ui/Button";

type Recovery = { case_id: string; state: string; ready_at: string };

export function AccountRecoveryAlerts({ userId }: { userId: string }) {
  const [rows, setRows] = useState<Recovery[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const pending = useRef(false);
  useEffect(() => {
    let cancelled = false;
    setRows([]);
    setError("");
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("my_account_recoveries");
        if (error) throw error;
        if (!cancelled) setRows((data || []) as Recovery[]);
      } catch {
        if (!cancelled) setError("Recovery requests could not be checked.");
      }
    })();
    return () => { cancelled = true; };
  }, [userId, version]);

  async function cancel(id: string) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.rpc("cancel_my_account_recovery", { p_case: id });
      if (error) throw error;
      setRows(current => current.filter(row => row.case_id !== id));
    } catch {
      setError("The request could not be cancelled. Contact support immediately.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  if (!rows.length && !error) return null;
  return <Card className="space-y-3 border-amber-400 p-5">
    <h2 className="font-semibold">Account recovery requests</h2>
    <p className="text-sm">If you did not request an authenticator reset, cancel it now and contact support.</p>
    {rows.map(row => <div key={row.case_id} className="space-y-2 border-t border-border pt-3">
      <p className="text-sm">Status: {row.state.replaceAll("_", " ")}. {row.state === "approved" ? `Waiting period ends ${new Date(row.ready_at).toLocaleString()}.` : "Contact support immediately if this request is unfamiliar."}</p>
      {row.state === "approved" ? <Button variant="destructive" disabled={busy} onClick={() => void cancel(row.case_id)}>Cancel recovery request</Button> : null}
    </div>)}
    {error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p><Button variant="outline" disabled={busy} onClick={() => setVersion(v => v + 1)}>Check again</Button></div> : null}
    <a href="/app/support" className="inline-block text-sm font-semibold underline">Contact support</a>
  </Card>;
}
