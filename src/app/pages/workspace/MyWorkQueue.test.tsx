import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ org: vi.fn(), mine: vi.fn() }));
vi.mock(
  "../../../lib/work-queue.service",
  () => ({
    workQueueService: { getOrgWork: mocks.org, getMyWork: mocks.mine },
  }),
);
vi.mock(
  "../../../lib/org-activity.service",
  () => ({ orgActivityService: { isExecutiveRole: () => true } }),
);
vi.mock(
  "../../context/AuthContext",
  () => ({ useAuth: () => ({ user: { id: "owner" } }) }),
);
import { MyWorkQueue } from "./MyWorkQueue";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.org.mockResolvedValue([]);
});
it("ignores a late response after switching organizations", async () => {
  let finish!: (rows: any[]) => void;
  mocks.org.mockImplementationOnce(() =>
    new Promise((resolve) => {
      finish = resolve;
    })
  ).mockResolvedValueOnce([{
    id: "new",
    title: "New organization task",
    subtitle: "",
    kind: "task",
    urgency: "high",
    href: "tasks",
  }]);
  const view = render(
    <MemoryRouter>
      <MyWorkQueue organizationId="old" />
    </MemoryRouter>,
  );
  view.rerender(
    <MemoryRouter>
      <MyWorkQueue organizationId="new" />
    </MemoryRouter>,
  );
  expect(await screen.findByText("New organization task")).toBeVisible();
  finish([{
    id: "old",
    title: "Old private task",
    subtitle: "",
    kind: "task",
    urgency: "high",
    href: "tasks",
  }]);
  await waitFor(() =>
    expect(screen.queryByText("Old private task")).not.toBeInTheDocument()
  );
});
