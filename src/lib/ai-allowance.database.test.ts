import { join } from "node:path";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, expect, it } from "vitest";

let db: PGlite;
const org = "20000000-0000-0000-0000-000000000001";
const user = "10000000-0000-0000-0000-000000000001";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA private;
    CREATE TABLE public.organization_members(organization_id uuid,user_id uuid);
    CREATE TABLE public.ai_agent_controls(organization_id uuid,agent_name text,enabled boolean,daily_action_budget integer);
    CREATE TABLE public.ai_org_controls(organization_id uuid,globally_enabled boolean);
    CREATE TABLE public.ai_daily_usage(organization_id uuid,agent_name text,usage_day date,action_count integer);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.user',true),'')::uuid$$;
    CREATE FUNCTION private.account_access_allowed() RETURNS boolean LANGUAGE sql AS $$SELECT current_setting('test.active',true)='true'$$;
    SELECT set_config('test.user','${user}',false),set_config('test.active','true',false);
    INSERT INTO public.organization_members VALUES('${org}','${user}');`,
  );
  await db.exec(
    await readFile(
      join(
        import.meta.dirname,
        "../../supabase/migrations/20261124020000_workspace_ai_allowance.sql",
      ),
      "utf8",
    ),
  );
}, 30000);
afterAll(async () => {
  await db?.close();
});
it("rejects anonymous, other organizations and suspended accounts", async () => {
  await db.exec("SET ROLE anon");
  await expect(
    db.query("SELECT * FROM public.workspace_ai_allowance($1)", [org]),
  ).rejects.toThrow(/permission denied/);
  await db.exec("SET ROLE authenticated");
  await expect(
    db.query("SELECT * FROM public.workspace_ai_allowance($1)", [
      "20000000-0000-0000-0000-000000000099",
    ]),
  ).rejects.toThrow(/access denied/);
  await db.exec("SELECT set_config('test.active','false',false)");
  await expect(
    db.query("SELECT * FROM public.workspace_ai_allowance($1)", [org]),
  ).rejects.toThrow(/access denied/);
  await db.exec("SELECT set_config('test.active','true',false)");
});
it("returns the enforcement default without exposing raw request usage", async () => {
  await db.exec("SET ROLE authenticated");
  const { rows } = await db.query<
    {
      daily_limit: number;
      used: number;
      remaining: number;
      paused: boolean;
      resets_at: string;
    }
  >("SELECT * FROM public.workspace_ai_allowance($1)", [org]);
  expect(rows[0]).toMatchObject({
    daily_limit: 100,
    used: 0,
    remaining: 100,
    paused: false,
  });
  await expect(db.query("SELECT * FROM public.ai_daily_usage")).rejects.toThrow(
    /permission denied/,
  );
});
it("uses only today's Assistant actions and clamps a lowered budget to zero", async () => {
  await db.exec("RESET ROLE");
  await db.query(
    "INSERT INTO public.ai_agent_controls VALUES($1,'Assistant',true,3)",
    [org],
  );
  await db.query(
    "INSERT INTO public.ai_daily_usage VALUES($1,'Assistant',(now() AT TIME ZONE 'UTC')::date,5),($1,'Assistant',(now() AT TIME ZONE 'UTC')::date-1,100),($1,'Other',(now() AT TIME ZONE 'UTC')::date,90)",
    [org],
  );
  await db.exec("SET ROLE authenticated");
  const { rows } = await db.query<
    {
      daily_limit: number;
      used: number;
      remaining: number;
      paused: boolean;
      resets_at: string;
    }
  >("SELECT * FROM public.workspace_ai_allowance($1)", [org]);
  expect(rows[0]).toMatchObject({
    daily_limit: 3,
    used: 5,
    remaining: 0,
    paused: false,
  });
  expect(new Date(rows[0].resets_at as string).getUTCHours()).toBe(0);
});
it("reports both the organization and agent pause switches", async () => {
  await db.exec("RESET ROLE");
  await db.query("INSERT INTO public.ai_org_controls VALUES($1,false)", [org]);
  expect(
    (await db.query<{ paused: boolean }>(
      "SELECT * FROM public.workspace_ai_allowance($1)",
      [org],
    )).rows[0].paused,
  ).toBe(true);
  await db.exec(
    "UPDATE public.ai_org_controls SET globally_enabled=true; UPDATE public.ai_agent_controls SET enabled=false",
  );
  expect(
    (await db.query<{ paused: boolean }>(
      "SELECT * FROM public.workspace_ai_allowance($1)",
      [org],
    )).rows[0].paused,
  ).toBe(true);
});
