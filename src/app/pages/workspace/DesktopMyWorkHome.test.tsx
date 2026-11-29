import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { beforeEach, expect, it, vi } from "vitest";
import { DesktopMyWorkHome } from "./DesktopMyWorkHome";
const mocks = vi.hoisted(() => ({load: vi.fn()}));
vi.mock("../../../lib/work-queue.service", () => ({workQueueService: {getOrgWork: mocks.load, getMyWork: mocks.load}}));
vi.mock("../../../lib/org-activity.service", () => ({orgActivityService: {isExecutiveRole: () => true}}));
vi.mock("../../context/AuthContext", () => ({useAuth: () => ({user: {id: "owner"}})}));
function Path() { const l=useLocation(); return <output aria-label="Current route">{l.pathname+l.search}</output>; }
function show() { return render(<MemoryRouter><DesktopMyWorkHome organization={{id: "org", name: "Demo"} as any} workspaceBasePath="/workspace/demo" /><Path /></MemoryRouter>); }
beforeEach(() => mocks.load.mockReset());
it("shows a retry instead of a clear-queue claim when loading fails", async () => {
  mocks.load.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce([]);
  show();
  expect(await screen.findByRole("alert")).toHaveTextContent("couldn’t load your work queue");
  expect(screen.queryByText("Your queue is clear.", {exact: false})).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", {name: "Try Again"}));
  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
  expect(await screen.findByText("Your queue is clear.", {exact:false})).toBeVisible();
});
it("opens the matching priority queue from an urgent summary", async () => {
  mocks.load.mockResolvedValue([{id:"1",kind:"exception",title:"Review collection",subtitle:"Needs review",urgency:"critical",href:"exception-center",createdAt:"2026-11-17"}]);
  show();
  fireEvent.click(await screen.findByRole("link", {name: /1 Urgent Review items/}));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/workspace/demo/my-work?priority=urgent");
});
