import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";
let db: PGlite;
beforeAll(async () => {
  db = new PGlite();
  await db.exec("CREATE TABLE public.properties(id integer PRIMARY KEY)");
  await db.exec(
    await readFile(
      join(
        import.meta.dirname,
        "../../supabase/migrations/20261123100000_property_3d_tours.sql",
      ),
      "utf8",
    ),
  );
}, 30000);
afterAll(async () => {
  await db?.close();
});
it("permits no tour and a canonical Matterport scan while rejecting arbitrary stored iframe sources", async () => {
  await db.query("INSERT INTO public.properties VALUES(1,null),(2,$1)", [
    "https://my.matterport.com/show/?m=AbCdEf12345",
  ]);
  for (
    const value of [
      "javascript:alert(1)",
      "https://evil.example/show/?m=AbCdEf12345",
      "https://my.matterport.com.evil.example/show/?m=AbCdEf12345",
      "https://my.matterport.com/show/?m=AbCdEf12345&tracking=1",
      "https://my.matterport.com/show/?m=invalid",
      "<iframe src='https://evil.example'></iframe>",
    ]
  ) {
    await expect(
      db.query("UPDATE public.properties SET virtual_tour_url=$1 WHERE id=1", [
        value,
      ]),
    ).rejects.toThrow(/property_virtual_tour_matterport_only/);
  }
  expect((await db.query("SELECT * FROM public.properties")).rows).toHaveLength(
    2,
  );
});
