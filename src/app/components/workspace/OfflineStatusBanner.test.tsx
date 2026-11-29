import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  count: vi.fn(),
  conflicts: vi.fn(),
  sync: vi.fn(),
  resolve: vi.fn(),
}));
vi.mock("../../../lib/workspace-sync.service", () => ({
  workspaceSyncService: {
    isOnline: () => true,
    getPendingCount: mocks.count,
    listConflicts: mocks.conflicts,
    syncAll: mocks.sync,
    resolveConflict: mocks.resolve,
    subscribe: () => () => {},
  },
}));
vi.mock(
  "sonner",
  () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }),
);
import { OfflineStatusBanner } from "./OfflineStatusBanner";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.count.mockResolvedValue(1);
  mocks.conflicts.mockResolvedValue([]);
  mocks.sync.mockResolvedValue({
    synced: 1,
    conflicts: 0,
    permanentFailures: 0,
    retryableFailures: 0,
  });
  mocks.resolve.mockResolvedValue(undefined);
});
it("surfaces failures while checking pending changes", async () => {
  mocks.count.mockRejectedValueOnce(new Error("IndexedDB unavailable"));
  render(<OfflineStatusBanner organizationId="org" />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "could not be checked",
  );
  fireEvent.click(screen.getByRole("button", { name: "Check again" }));
  expect(await screen.findByRole("button", { name: "Sync now" })).toBeEnabled();
});
it("keeps a failed sync visible and allows a later retry", async () => {
  mocks.sync.mockRejectedValueOnce(new Error("offline"));
  render(<OfflineStatusBanner organizationId="org" />);
  fireEvent.click(await screen.findByRole("button", { name: "Sync now" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Sync could not finish",
  );
  fireEvent.click(screen.getByRole("button", { name: "Sync now" }));
  await waitFor(() => expect(mocks.sync).toHaveBeenCalledTimes(2));
});
it("requires an explicit review before retrying local changes over the server version", async () => {
  mocks.conflicts.mockResolvedValue([{
    id: "conflict-1",
    entityType: "maintenance_update",
  }]);
  render(<OfflineStatusBanner organizationId="org" />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Use my changes" }),
  );
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "Replace the saved version?",
  );
  expect(mocks.resolve).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(mocks.resolve).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Use my changes" }));
  fireEvent.click(screen.getByRole("button", { name: "Retry my change" }));
  await waitFor(() =>
    expect(mocks.resolve).toHaveBeenCalledWith("conflict-1", "retry_local")
  );
  expect(mocks.sync).toHaveBeenCalledWith("org");
});
it("ignores a pending check from the previous organization", async () => {
  let finish!: (count: number) => void;
  mocks.count.mockImplementationOnce(() =>
    new Promise((resolve) => {
      finish = resolve;
    })
  ).mockResolvedValue(2);
  const view = render(<OfflineStatusBanner organizationId="old" />);
  view.rerender(<OfflineStatusBanner organizationId="new" />);
  expect(await screen.findByText("2 changes waiting to sync")).toBeVisible();
  finish(50);
  await waitFor(() =>
    expect(screen.queryByText("50 changes waiting to sync")).not
      .toBeInTheDocument()
  );
});
