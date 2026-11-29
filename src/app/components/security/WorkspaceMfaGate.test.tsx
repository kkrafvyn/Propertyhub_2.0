import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { WorkspaceMfaGate } from "./WorkspaceMfaGate";
import { hasMfaAssurance, hasWorkspaceMfaSkip } from "../../../lib/security/mfa";
vi.mock("../../../lib/security/mfa", () => ({
  hasMfaAssurance: vi.fn(),
  hasWorkspaceMfaSkip: vi.fn(),
  workspaceRoleRequiresMfa: (role: string) => role === "owner",
}));
vi.mock("../ux", () => ({
  PageLoadingSkeleton: () => <div>Checking security</div>,
}));
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(hasWorkspaceMfaSkip).mockReturnValue(false);
});
it("allows a workspace user to defer two-factor setup for this session", async () => {
  vi.mocked(hasWorkspaceMfaSkip).mockReturnValue(true);
  vi.mocked(hasMfaAssurance).mockResolvedValue(false);
  render(
    <MemoryRouter initialEntries={["/workspace"]}>
      <Routes>
        <Route
          path="/workspace"
          element={
            <WorkspaceMfaGate role="owner">
              <div>Protected content</div>
            </WorkspaceMfaGate>
          }
        />
        <Route path="/app/security" element={<div>Verify authenticator</div>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText("Protected content")).toBeInTheDocument();
  expect(screen.queryByText("Verify authenticator")).not.toBeInTheDocument();
});
it("requires verification when workspace two-factor has not been deferred", async () => {
  vi.mocked(hasMfaAssurance).mockResolvedValue(false);
  render(
    <MemoryRouter initialEntries={["/workspace"]}>
      <Routes>
        <Route
          path="/workspace"
          element={<WorkspaceMfaGate role="owner"><div>Protected content</div></WorkspaceMfaGate>}
        />
        <Route path="/app/security" element={<div>Verify authenticator</div>} />
      </Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText("Verify authenticator")).toBeInTheDocument();
});
it("allows a required role only after verification succeeds", async () => {
  vi.mocked(hasMfaAssurance).mockResolvedValue(true);
  render(
    <MemoryRouter>
      <WorkspaceMfaGate role="owner">
        <div>Protected content</div>
      </WorkspaceMfaGate>
    </MemoryRouter>,
  );
  expect(await screen.findByText("Protected content")).toBeInTheDocument();
});
