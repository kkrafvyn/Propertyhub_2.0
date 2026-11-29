import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  results: {} as Record<string, { count: number | null; error: unknown }>,
  calls: [] as unknown[][],
}));
vi.mock("./supabase", () => ({
  supabase: {
    from: (table: string) => {
      const query: any = {};
      for (const name of ["select", "eq", "neq", "gt", "in"]) {
        query[name] = (...args: unknown[]) => {
          mocks.calls.push([table, name, ...args]);
          return query;
        };
      }
      query.then = (resolve: any) =>
        Promise.resolve(mocks.results[table]).then(resolve);
      return query;
    },
  },
}));
import { workspaceActivationService } from "./workspace-activation.service";
beforeEach(() => {
  mocks.calls = [];
  mocks.results = Object.fromEntries(
    [
      "properties",
      "organization_members",
      "organization_invitations",
      "workspace_tasks",
    ].map((table) => [table, { count: 0, error: null }]),
  );
});
it("scopes every milestone to the organization and excludes the current member", async () => {
  mocks.results.properties.count = 2;
  mocks.results.organization_invitations.count = 1;
  expect(await workspaceActivationService.load("org-a", "user-a")).toEqual({
    property: true,
    team: true,
    task: false,
  });
  for (const table of Object.keys(mocks.results)) {
    expect(mocks.calls).toContainEqual([
      table,
      "eq",
      "organization_id",
      "org-a",
    ]);
  }
  expect(mocks.calls).toContainEqual([
    "organization_members",
    "neq",
    "user_id",
    "user-a",
  ]);
  expect(mocks.calls).toContainEqual([
    "organization_invitations",
    "eq",
    "status",
    "pending",
  ]);
});
it("keeps inaccessible progress unknown rather than claiming completion or failure", async () => {
  mocks.results.properties = { count: null, error: new Error("denied") };
  mocks.results.organization_members = {
    count: null,
    error: new Error("denied"),
  };
  expect(await workspaceActivationService.load("org", "user")).toEqual({
    property: null,
    team: null,
    task: false,
  });
  mocks.results.organization_invitations.count = 1;
  expect((await workspaceActivationService.load("org", "user")).team).toBe(
    true,
  );
});
it("does not query without account and organization scope", async () => {
  await expect(workspaceActivationService.load("", "user")).rejects.toThrow(
    "Sign in",
  );
  expect(mocks.calls).toHaveLength(0);
});
