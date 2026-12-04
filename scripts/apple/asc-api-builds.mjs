#!/usr/bin/env node
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { request } = require("../../secrets/apple-store/api.cjs");

for (const [name, id] of [
  ["workspace", "6826415308"],
  ["consumer", "6811717467"],
]) {
  console.log(`\n======== ${name} builds ========`);
  const builds = request(`builds?filter[app]=${id}&limit=20&sort=-uploadedDate`);
  for (const b of builds.data || []) {
    const a = b.attributes || {};
    console.log(
      `${b.id} v=${a.version} proc=${a.processingState} expired=${a.expired} uploaded=${a.uploadedDate} minOs=${a.minOsVersion} enc=${a.usesNonExemptEncryption}`,
    );
  }
  try {
    const subs = request(`reviewSubmissions?filter[app]=${id}&limit=10`);
    for (const s of subs.data || []) {
      console.log("SUBMISSION", s.id, JSON.stringify(s.attributes));
    }
  } catch (e) {
    console.log("SUBMISSIONS", e.message);
  }
}
