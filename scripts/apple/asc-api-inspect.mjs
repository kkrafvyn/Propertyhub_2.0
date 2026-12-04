#!/usr/bin/env node
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { request } = require("../../secrets/apple-store/api.cjs");

const APPS = [
  { name: "workspace", id: "6826415308" },
  { name: "consumer", id: "6811717467" },
];

function briefErrors(e) {
  try {
    return JSON.parse(e.message);
  } catch {
    return String(e.message || e);
  }
}

for (const app of APPS) {
  console.log(`\n======== ${app.name} ${app.id} ========`);
  const versions = request(
    `apps/${app.id}/appStoreVersions?limit=20`,
  );
  for (const v of versions.data || []) {
    const a = v.attributes || {};
    console.log(`VERSION ${v.id} ${a.platform} ${a.versionString} ${a.appStoreState}`);
    try {
      const locs = request(`appStoreVersions/${v.id}/appStoreVersionLocalizations`);
      for (const loc of locs.data || []) {
        const la = loc.attributes || {};
        console.log(
          `  LOC ${loc.id} ${la.locale} promo=${Boolean(la.promotionalText)} desc=${(la.description || "").length} kw=${la.keywords || ""}`,
        );
        try {
          const sets = request(`appStoreVersionLocalizations/${loc.id}/appScreenshotSets`);
          for (const set of sets.data || []) {
            const sa = set.attributes || {};
            const shots = request(`appScreenshotSets/${set.id}/appScreenshots`);
            const shotInfo = (shots.data || []).map((s) => {
              const x = s.attributes || {};
              return `${s.id}:${x.fileName || "?"}:${x.imageAsset?.width || "?"}x${x.imageAsset?.height || "?"}:${x.assetDeliveryState?.state || "?"}`;
            });
            console.log(`    SET ${set.id} ${sa.screenshotDisplayType} n=${shotInfo.length}`);
            for (const line of shotInfo) console.log(`      ${line}`);
          }
        } catch (e) {
          console.log("    SETS_ERR", briefErrors(e));
        }
        try {
          const previews = request(`appStoreVersionLocalizations/${loc.id}/appPreviewSets`);
          for (const set of previews.data || []) {
            const pa = set.attributes || {};
            const items = request(`appPreviewSets/${set.id}/appPreviews`);
            console.log(
              `    PREVIEWSET ${set.id} ${pa.previewType} n=${(items.data || []).length}`,
              (items.data || []).map((p) => `${p.attributes?.fileName}:${p.attributes?.videoUrl ? "video" : ""}:${p.attributes?.assetDeliveryState?.state}`),
            );
          }
        } catch (e) {
          console.log("    PREVIEWS_ERR", briefErrors(e));
        }
      }
    } catch (e) {
      console.log("  LOC_ERR", briefErrors(e));
    }
    try {
      const builds = request(`appStoreVersions/${v.id}/build`);
      const b = builds.data;
      console.log(`  BUILD ${b ? `${b.id} ${JSON.stringify(b.attributes || {})}` : "NONE"}`);
    } catch (e) {
      console.log("  BUILD_ERR", briefErrors(e));
    }
    try {
      const review = request(`appStoreVersions/${v.id}/appStoreReviewDetail`);
      const r = review.data?.attributes || {};
      console.log(
        `  REVIEW contact=${r.contactFirstName || ""} ${r.contactLastName || ""} email=${r.contactEmail || ""} demo=${r.demoAccountRequired} user=${r.demoAccountName || ""} notes=${Boolean(r.notes)}`,
      );
    } catch (e) {
      console.log("  REVIEW_ERR", briefErrors(e));
    }
  }
}
