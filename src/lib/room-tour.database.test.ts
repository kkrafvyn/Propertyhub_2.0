import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
let db: PGlite;
const owner = "10000000-0000-0000-0000-000000000001",
  other = "10000000-0000-0000-0000-000000000002";
const org = "20000000-0000-0000-0000-000000000001",
  org2 = "20000000-0000-0000-0000-000000000002";
const property = "30000000-0000-0000-0000-000000000001",
  property2 = "30000000-0000-0000-0000-000000000002";
const room = "40000000-0000-0000-0000-000000000001",
  foreign = "40000000-0000-0000-0000-000000000002";
beforeAll(async () => {
  db = new PGlite();
  await db.exec(
    `CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA private; CREATE SCHEMA auth;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT CASE WHEN current_user='anon' THEN null ELSE nullif(current_setting('test.user',true),'')::uuid END$$;
    CREATE TABLE public.organizations(id uuid PRIMARY KEY,verified boolean,suspended boolean);
    CREATE TABLE public.organization_members(organization_id uuid,user_id uuid);
    CREATE TABLE public.properties(id uuid PRIMARY KEY,organization_id uuid);
    CREATE TABLE public.listings(property_id uuid,organization_id uuid,status text,visibility text);
    CREATE TABLE public.property_media(id uuid PRIMARY KEY,property_id uuid,organization_id uuid,storage_path text);
    INSERT INTO public.organizations VALUES('${org}',true,false),('${org2}',true,false);
    INSERT INTO public.organization_members VALUES('${org}','${owner}'),('${org2}','${other}');
    INSERT INTO public.properties VALUES('${property}','${org}'),('${property2}','${org2}');
    INSERT INTO public.listings VALUES('${property}','${org}','listed','public'),('${property2}','${org2}','listed','public');
    GRANT USAGE ON SCHEMA auth,private TO anon,authenticated,service_role;
    GRANT SELECT ON public.organizations,public.properties,public.listings,public.property_media,public.organization_members TO anon,authenticated;
    GRANT UPDATE ON public.properties TO authenticated;
    ALTER TABLE public.property_media ENABLE ROW LEVEL SECURITY;
    CREATE POLICY media_base ON public.property_media FOR SELECT USING(EXISTS(SELECT 1 FROM public.listings l WHERE l.property_id=property_media.property_id AND l.status='listed' AND l.visibility='public') OR EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=property_media.organization_id AND m.user_id=auth.uid()));
    ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
    CREATE POLICY property_read ON public.properties FOR SELECT USING(true);
    CREATE POLICY property_write ON public.properties FOR UPDATE USING(EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=properties.organization_id AND m.user_id=auth.uid())) WITH CHECK(EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=properties.organization_id AND m.user_id=auth.uid()));`,
  );
  await db.exec(
    await readFile(
      join(
        import.meta.dirname,
        "../../supabase/migrations/20261124040000_camera_room_tours.sql",
      ),
      "utf8",
    ),
  );
  await db.query(
    "INSERT INTO public.property_media VALUES($1,$2,$3,'private-room.jpg','photo'),($4,$5,$6,'foreign-room.jpg','equirectangular')",
    [room, property, org, foreign, property2, org2],
  );
}, 30000);
afterAll(async () => {
  await db?.close();
});
it("keeps staged room metadata and storage private until the owner saves the tour", async () => {
  await db.exec("SET ROLE anon");
  expect((await db.query("SELECT * FROM public.property_media")).rows)
    .toHaveLength(0);
  expect(
    (await db.query<{ allowed: boolean }>(
      "SELECT private.property_media_is_publicly_listed('private-room.jpg') AS allowed",
    )).rows[0].allowed,
  ).toBe(false);
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('test.user',$1,false)", [owner]);
  await db.exec("SET ROLE authenticated");
  expect((await db.query("SELECT * FROM public.property_media")).rows)
    .toHaveLength(1);
  await db.query(
    "UPDATE public.properties SET room_tour_media_ids=$1 WHERE id=$2",
    [[room], property],
  );
  await db.exec("SET ROLE anon");
  expect((await db.query("SELECT * FROM public.property_media")).rows)
    .toHaveLength(1);
  expect(
    (await db.query<{ allowed: boolean }>(
      "SELECT private.property_media_is_publicly_listed('private-room.jpg') AS allowed",
    )).rows[0].allowed,
  ).toBe(true);
});
it("rejects another property's rooms, duplicate IDs, nulls and oversized tours", async () => {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('test.user',$1,false)", [owner]);
  await db.exec("SET ROLE authenticated");
  for (
    const ids of [
      [foreign],
      [room, room],
      [null],
      Array.from({ length: 13 }, () => room),
    ]
  ) {
    await expect(
      db.query(
        "UPDATE public.properties SET room_tour_media_ids=$1 WHERE id=$2",
        [ids, property],
      ),
    ).rejects.toThrow(/rooms|Tour rooms/);
  }
  expect(
    (await db.query<{ ids: string[] }>(
      "SELECT room_tour_media_ids AS ids FROM public.properties WHERE id=$1",
      [property],
    )).rows[0].ids,
  ).toEqual([room]);
});
it("hides a room again when it is removed from the saved tour and preserves listing access gates", async () => {
  await db.exec("RESET ROLE");
  await db.query(
    "UPDATE public.properties SET room_tour_media_ids='{}' WHERE id=$1",
    [property],
  );
  await db.exec("SET ROLE anon");
  expect((await db.query("SELECT * FROM public.property_media")).rows)
    .toHaveLength(0);
  await db.exec("RESET ROLE");
  await db.query(
    "UPDATE public.properties SET room_tour_media_ids=$1 WHERE id=$2",
    [[room], property],
  );
  await db.query("UPDATE public.organizations SET suspended=true WHERE id=$1", [
    org,
  ]);
  expect(
    (await db.query<{ allowed: boolean }>(
      "SELECT private.property_media_is_publicly_listed('private-room.jpg') AS allowed",
    )).rows[0].allowed,
  ).toBe(false);
  await db.exec("SET ROLE anon");
  expect((await db.query("SELECT * FROM public.property_media")).rows)
    .toHaveLength(0);
});
