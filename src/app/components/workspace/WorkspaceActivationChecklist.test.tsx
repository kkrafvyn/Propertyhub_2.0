import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock(
  "../../../lib/workspace-activation.service",
  () => ({ workspaceActivationService: { load: mocks.load } }),
);
import { WorkspaceActivationChecklist } from "./WorkspaceActivationChecklist";
const props = {
  organizationId: "org",
  userId: "user",
  basePath: "/workspace/demo",
  setupComplete: true,
};
beforeEach(() => mocks.load.mockReset());
it("links to the next setup actions and preserves unknown progress", async () => {
  mocks.load.mockResolvedValue({ property: true, team: false, task: null });
  render(
    <MemoryRouter>
      <WorkspaceActivationChecklist {...props} />
    </MemoryRouter>,
  );
  expect(
    await screen.findByText(
      "2 of 4 steps complete. Pick up where you left off.",
    ),
  ).toBeVisible();
  expect(screen.getByRole("link", { name: "Invite a teammate" }))
    .toHaveAttribute("href", "/workspace/demo/team");
  expect(screen.getByText("Progress unavailable")).toBeVisible();
});
it("hides the checklist only when all real milestones are complete", async () => {
  mocks.load.mockResolvedValue({ property: true, team: true, task: true });
  render(
    <MemoryRouter>
      <WorkspaceActivationChecklist {...props} />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Workspace setup checklist" }))
      .not.toBeInTheDocument()
  );
});
