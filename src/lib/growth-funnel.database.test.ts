import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
let db:PGlite;
const user="10000000-0000-0000-0000-000000000001", org="20000000-0000-0000-0000-000000000001";
describe("growth event database boundaries",()=>{
 beforeAll(async()=>{
  db=new PGlite(); await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth; CREATE SCHEMA private;
   CREATE TABLE public.users(id uuid PRIMARY KEY,is_platform_admin boolean);
   CREATE TABLE auth.users(id uuid PRIMARY KEY,email_confirmed_at timestamptz);
   CREATE TABLE public.organizations(id uuid PRIMARY KEY,company_setup_completed boolean);
   CREATE TABLE public.organization_members(organization_id uuid,user_id uuid);
   CREATE TABLE public.organization_enrollment_requests(requester_user_id uuid);
   CREATE TABLE public.properties(organization_id uuid);
   CREATE TABLE public.organization_invitations(organization_id uuid,invited_by uuid,status text,expires_at timestamptz);
   CREATE TABLE public.workspace_tasks(organization_id uuid,status text,completed_at timestamptz);
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT nullif(current_setting('test.user',true),'')::uuid$$;
   CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$SELECT jsonb_build_object('aal',current_setting('test.aal',true))$$;
   CREATE FUNCTION private.account_access_allowed() RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
   INSERT INTO public.users VALUES('${user}',true); INSERT INTO auth.users VALUES('${user}',null);
   INSERT INTO public.organizations VALUES('${org}',false);
   SELECT set_config('test.user','${user}',false),set_config('test.aal','aal1',false);`);
  await db.exec(await readFile(join(import.meta.dirname,'../../supabase/migrations/20261115020000_growth_funnel.sql'),'utf8'));
  await db.exec(await readFile(join(import.meta.dirname,'../../supabase/migrations/20261124010000_workspace_activation_milestones.sql'),'utf8'));
 },30000);
 afterAll(async()=>{await db?.close()});
 it("deduplicates signup and forbids raw reads and anonymous recording",async()=>{
  await db.exec('SET ROLE authenticated');
  await db.query("SELECT public.record_growth_event('signup_completed')");await db.query("SELECT public.record_growth_event('signup_completed')");
  await expect(db.query('SELECT * FROM public.growth_funnel_events')).rejects.toThrow(/permission denied/);
  await db.exec('SET ROLE anon');await expect(db.query("SELECT public.record_growth_event('signup_completed')")).rejects.toThrow(/permission denied/);
  await db.exec('RESET ROLE');expect((await db.query('SELECT * FROM public.growth_funnel_events')).rows).toHaveLength(1);
 });
 it("requires real milestones and organization membership",async()=>{
  await db.exec('SET ROLE authenticated');
  await expect(db.query("SELECT public.record_growth_event('account_verified')")).rejects.toThrow(/Confirmed/);
  await expect(db.query("SELECT public.record_growth_event('enrollment_submitted')")).rejects.toThrow(/Enrollment/);
  await expect(db.query("SELECT public.record_growth_event('first_property_created',$1)",[org])).rejects.toThrow(/access denied/);
  await db.exec('RESET ROLE');await db.query('INSERT INTO public.organization_members VALUES($1,$2)',[org,user]);await db.exec('SET ROLE authenticated');
  await expect(db.query("SELECT public.record_growth_event('first_property_created',$1)",[org])).rejects.toThrow(/Property required/);
  await expect(db.query("SELECT public.record_growth_event('workspace_setup_completed',$1)",[org])).rejects.toThrow(/Completed/);
  await db.exec('RESET ROLE');await db.query('INSERT INTO public.properties VALUES($1)',[org]);await db.query('UPDATE public.organizations SET company_setup_completed=true');await db.exec('SET ROLE authenticated');
  await db.query("SELECT public.record_growth_event('first_property_created',$1)",[org]);await db.query("SELECT public.record_growth_event('workspace_setup_completed',$1)",[org]);
 });
 it("requires a real invitation and completed task for activation milestones",async()=>{
  await db.exec('SET ROLE authenticated');
  for(const event of ['first_staff_invited','first_task_completed']) {
   await expect(db.query('SELECT public.record_growth_event($1,null)',[event])).rejects.toThrow(/access denied/);
   await expect(db.query('SELECT public.record_growth_event($1,$2)',[event,'20000000-0000-0000-0000-000000000099'])).rejects.toThrow(/access denied/);
  }
  await expect(db.query("SELECT public.record_growth_event('first_staff_invited',$1)",[org])).rejects.toThrow(/invitation required/);
  await expect(db.query("SELECT public.record_growth_event('first_task_completed',$1)",[org])).rejects.toThrow(/Completed task/);
  await db.exec('RESET ROLE');
  await db.query("INSERT INTO public.organization_invitations VALUES($1,$2,'pending',now()-interval '1 day')",[org,user]);
  await db.query("INSERT INTO public.workspace_tasks VALUES($1,'completed',null)",[org]);
  await db.exec('SET ROLE authenticated');
  await expect(db.query("SELECT public.record_growth_event('first_staff_invited',$1)",[org])).rejects.toThrow(/invitation required/);
  await expect(db.query("SELECT public.record_growth_event('first_task_completed',$1)",[org])).rejects.toThrow(/Completed task/);
  await db.exec('RESET ROLE');
  await db.query("UPDATE public.organization_invitations SET expires_at=now()+interval '1 day'");
  await db.query('UPDATE public.workspace_tasks SET completed_at=now()');
  await db.exec('SET ROLE authenticated');
  for(const event of ['first_staff_invited','first_task_completed']) {
   await db.query('SELECT public.record_growth_event($1,$2)',[event,org]);
   await db.query('SELECT public.record_growth_event($1,$2)',[event,org]);
  }
 });
 it("requires owner MFA to return aggregate counts",async()=>{
  await db.exec('SET ROLE authenticated');await expect(db.query('SELECT * FROM public.admin_growth_funnel()')).rejects.toThrow(/MFA/);
  await db.query("SELECT set_config('test.aal','aal2',false)");const result=await db.query('SELECT * FROM public.admin_growth_funnel()');expect(result.rows).toHaveLength(5);
 });
});
