import { useCallback, useEffect, useRef, useState } from "react";
import { CloudOff, RefreshCw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "../ui/Button";
import { workspaceSyncService } from "../../../lib/workspace-sync.service";
import type { OfflineConflictRecord } from "../../../lib/offline-db";
import { ActionDialog } from "../ux/ActionDialog";

interface OfflineStatusBannerProps {
  organizationId?: string;
}

export function OfflineStatusBanner({ organizationId }: OfflineStatusBannerProps) {
  return <ScopedOfflineStatusBanner key={organizationId || "none"} organizationId={organizationId} />;
}

function ScopedOfflineStatusBanner({ organizationId }: OfflineStatusBannerProps) {
  const [online, setOnline] = useState(workspaceSyncService.isOnline());
  const [pending, setPending] = useState(0);
  const [conflicts, setConflicts] = useState<OfflineConflictRecord[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resolution, setResolution] = useState<{id: string; strategy: "keep_server" | "retry_local"} | null>(null);
  const mounted = useRef(true);
  const busy = useRef(false);
  const refreshId = useRef(0);

  const refreshPending = useCallback(async () => {
    const id = ++refreshId.current;
    try {
      const [count, conflictRows] = await Promise.all([
        workspaceSyncService.getPendingCount(organizationId),
        workspaceSyncService.listConflicts(organizationId),
      ]);
      if (!mounted.current || id !== refreshId.current) return;
      setPending(count);
      setConflicts(conflictRows);
      setError(null);
    } catch {
      if (mounted.current && id === refreshId.current) setError("Offline changes could not be checked. Try again before assuming everything has synced.");
    }
  }, [organizationId]);

  const sync = async (conflictResolution?: typeof resolution) => {
    if (busy.current || !online) return;
    busy.current = true;
    setSyncing(true);
    setError(null);
    try {
      if (conflictResolution) {
        await workspaceSyncService.resolveConflict(conflictResolution.id, conflictResolution.strategy);
      }
      if (!conflictResolution || conflictResolution.strategy === "retry_local") {
        const result = await workspaceSyncService.syncAll(organizationId);
        if (mounted.current) {
          if (result.conflicts > 0) toast.warning(`${result.conflicts} sync conflict${result.conflicts === 1 ? "" : "s"} need review.`);
          else if (result.permanentFailures > 0) toast.error(`${result.permanentFailures} change${result.permanentFailures === 1 ? "" : "s"} need manual review.`);
          else if (result.retryableFailures > 0) toast.error(`${result.retryableFailures} change${result.retryableFailures === 1 ? "" : "s"} could not sync. Use Sync now to retry.`);
          else if (result.synced > 0) toast.success(`${result.synced} change${result.synced === 1 ? "" : "s"} synced.`);
        }
      }
      if (mounted.current) setResolution(null);
      await refreshPending();
    } catch {
      if (mounted.current) setError("Sync could not finish. Your remaining local changes are still available. Try again when your connection is stable.");
    } finally {
      busy.current = false;
      if (mounted.current) setSyncing(false);
    }
  };

  useEffect(() => {
    mounted.current = true;
    void refreshPending();
    const unsubscribe = workspaceSyncService.subscribe(() => {
      void refreshPending();
    });

    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      mounted.current = false;
      ++refreshId.current;
      unsubscribe();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshPending]);

  if (online && pending === 0 && conflicts.length === 0 && !error && !syncing) return null;

  return (
    <div className="space-y-0 border-b">
      <div
        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm ${
          online
            ? "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-100"
            : "border-destructive/30 bg-destructive/10 text-destructive"
        }`}
      >
        <div className="flex items-center gap-2">
          <CloudOff className="h-4 w-4 shrink-0" />
          <span role="status" aria-live="polite">
            {online
              ? `${pending} change${pending === 1 ? "" : "s"} waiting to sync`
              : "You are offline — changes save locally. Reconnect, then use Sync now to retry."}
          </span>
        </div>
        {online && pending > 0 ? (
          <Button
            size="sm"
            variant="outline"
            disabled={syncing}
            onClick={() => void sync()}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            Sync now
          </Button>
        ) : null}
      </div>

      {error && <div role="alert" className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm text-destructive"><span>{error}</span><Button size="sm" variant="outline" disabled={syncing} onClick={() => void refreshPending()}>Check again</Button></div>}

      {conflicts.length > 0 ? (
        <div className="flex flex-col gap-2 border-t border-destructive/20 bg-destructive/5 px-4 py-2 text-sm text-destructive">
          {conflicts.slice(0, 3).map((conflict) => (
            <div key={conflict.id} className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Sync conflict on {conflict.entityType.replace(/_/g, " ")} — server changed while you were offline.
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={syncing || !online}
                  onClick={() => setResolution({id: conflict.id, strategy: "keep_server"})}
                >
                  Keep server
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={syncing || !online}
                  onClick={() => setResolution({id: conflict.id, strategy: "retry_local"})}
                >
                  Use my changes
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      <ActionDialog
        open={resolution !== null}
        onOpenChange={open => { if (!open) setResolution(null); }}
        title={resolution?.strategy === "keep_server" ? "Discard this local change?" : "Replace the saved version?"}
        description={resolution?.strategy === "keep_server" ? "The server version will be kept and this conflicting local change will be removed." : "Your local change will be retried against the latest saved version. Review it before replacing another teammate’s work."}
        confirmLabel={resolution?.strategy === "keep_server" ? "Keep server version" : "Retry my change"}
        tone="destructive"
        pending={syncing}
        onConfirm={() => sync(resolution)}
      />
    </div>
  );
}
