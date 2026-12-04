#!/usr/bin/env node
/**
 * Upload the recommended brag screenshots at Apple-required sizes, then
 * attach a build and submit when the version is ready.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { api, md5file, uploadOperations } from "./asc-api-client.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const WS = path.join(ROOT, "apple-store-assets/workspace/upload-ready");
const CS = path.join(ROOT, "apple-store-assets/consumer/upload-ready");

const JOBS = [
  {
    name: "workspace-ios",
    appId: "6826415308",
    versionId: "371cb31d-d5ce-4e77-bdf7-dd857e1abf16",
    locId: "99313f33-e5ef-49ea-87c4-524960826112",
    platform: "IOS",
    replaceExisting: true,
    sets: [
      { type: "APP_IPHONE_61", files: glob(path.join(WS, "iphone-63-screenshots")) },
      { type: "APP_IPAD_PRO_3GEN_129", files: glob(path.join(WS, "ipad-13-screenshots")) },
      { type: "APP_IPHONE_67", files: glob(path.join(WS, "iphone-67-screenshots")) },
    ],
  },
  {
    name: "consumer-ios",
    appId: "6811717467",
    versionId: "501f8ee4-78e4-4f50-a236-a9d63fa90454",
    locId: "a57031c6-7b6b-4ab7-a128-3546c3b4d39d",
    platform: "IOS",
    replaceExisting: true,
    sets: [
      { type: "APP_IPHONE_61", files: glob(path.join(CS, "iphone-63-screenshots")) },
      { type: "APP_IPAD_PRO_3GEN_129", files: glob(path.join(CS, "ipad-13-screenshots")) },
      { type: "APP_IPHONE_67", files: glob(path.join(CS, "iphone-67-screenshots")) },
    ],
  },
];

function glob(dir) {
  return fs
    .readdirSync(dir)
    .filter((n) => /\.(jpe?g|png)$/i.test(n))
    .sort()
    .map((n) => path.join(dir, n));
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function listSets(locId) {
  const res = api(`appStoreVersionLocalizations/${locId}/appScreenshotSets`);
  return res.data || [];
}

function ensureSet(locId, displayType, existing) {
  const found = existing.find((s) => s.attributes?.screenshotDisplayType === displayType);
  if (found) return found.id;
  const created = api("appScreenshotSets", {
    method: "POST",
    body: {
      data: {
        type: "appScreenshotSets",
        attributes: { screenshotDisplayType: displayType },
        relationships: {
          appStoreVersionLocalization: {
            data: { type: "appStoreVersionLocalizations", id: locId },
          },
        },
      },
    },
  });
  return created.data.id;
}

function listShots(setId) {
  return api(`appScreenshotSets/${setId}/appScreenshots`).data || [];
}

function deleteShot(id) {
  api(`appScreenshots/${id}`, { method: "DELETE" });
}

function uploadShot(setId, filePath) {
  const fileName = path.basename(filePath);
  const fileSize = fs.statSync(filePath).size;
  const reserved = api("appScreenshots", {
    method: "POST",
    body: {
      data: {
        type: "appScreenshots",
        attributes: { fileName, fileSize },
        relationships: {
          appScreenshotSet: { data: { type: "appScreenshotSets", id: setId } },
        },
      },
    },
  });
  const shot = reserved.data;
  uploadOperations(filePath, shot.attributes.uploadOperations);
  api(`appScreenshots/${shot.id}`, {
    method: "PATCH",
    body: {
      data: {
        type: "appScreenshots",
        id: shot.id,
        attributes: { uploaded: true, sourceFileChecksum: md5file(filePath) },
      },
    },
  });
  return { id: shot.id, fileName };
}

function waitComplete(shotId) {
  for (let i = 0; i < 20; i++) {
    const s = api(`appScreenshots/${shotId}`).data;
    const state = s.attributes?.assetDeliveryState?.state;
    const errors = s.attributes?.assetDeliveryState?.errors;
    if (state === "COMPLETE") return { state };
    if (state === "FAILED") return { state, errors };
    sleep(1500);
  }
  return { state: "TIMEOUT" };
}

function latestValidBuild(appId, platform) {
  const builds = api("builds", {
    query: { "filter[app]": appId, limit: 20, sort: "-uploadedDate", include: "preReleaseVersion" },
  });
  const vers = Object.fromEntries((builds.included || []).map((x) => [x.id, x]));
  return (builds.data || []).find((b) => {
    const v = vers[b.relationships?.preReleaseVersion?.data?.id];
    return (
      b.attributes?.processingState === "VALID" &&
      b.attributes?.expired === false &&
      v?.attributes?.platform === platform
    );
  });
}

function attachBuild(versionId, buildId) {
  return api(`appStoreVersions/${versionId}`, {
    method: "PATCH",
    body: {
      data: {
        type: "appStoreVersions",
        id: versionId,
        relationships: { build: { data: { type: "builds", id: buildId } } },
      },
    },
  });
}

function submitVersion(appId, versionId, platform) {
  try {
    const created = api("reviewSubmissions", {
      method: "POST",
      body: {
        data: {
          type: "reviewSubmissions",
          attributes: { platform },
          relationships: { app: { data: { type: "apps", id: appId } } },
        },
      },
    });
    const subId = created.data.id;
    api("reviewSubmissionItems", {
      method: "POST",
      body: {
        data: {
          type: "reviewSubmissionItems",
          relationships: {
            reviewSubmission: { data: { type: "reviewSubmissions", id: subId } },
            appStoreVersion: { data: { type: "appStoreVersions", id: versionId } },
          },
        },
      },
    });
    const submitted = api(`reviewSubmissions/${subId}`, {
      method: "PATCH",
      body: {
        data: {
          type: "reviewSubmissions",
          id: subId,
          attributes: { submitted: true },
        },
      },
    });
    return { method: "reviewSubmissions", id: subId, attributes: submitted.data?.attributes };
  } catch (e) {
    const fallback = api("appStoreVersionSubmissions", {
      method: "POST",
      body: {
        data: {
          type: "appStoreVersionSubmissions",
          relationships: {
            appStoreVersion: { data: { type: "appStoreVersions", id: versionId } },
          },
        },
      },
    });
    return { method: "appStoreVersionSubmissions", id: fallback.data?.id, attributes: fallback.data?.attributes, priorError: e.message };
  }
}

const report = [];
for (const job of JOBS) {
  console.log(`\n=== ${job.name} ===`);
  const version = api(`appStoreVersions/${job.versionId}`).data;
  console.log("state", version.attributes?.appStoreState, version.attributes?.platform);
  const existing = listSets(job.locId);
  for (const set of job.sets) {
    if (!set.files.length) {
      console.log("skip empty", set.type);
      continue;
    }
    let setId;
    try {
      setId = ensureSet(job.locId, set.type, existing);
    } catch (e) {
      console.log("SET_FAIL", set.type, e.message);
      report.push({ job: job.name, set: set.type, error: e.message });
      continue;
    }
    if (job.replaceExisting) {
      for (const shot of listShots(setId)) {
        console.log("delete", shot.attributes?.fileName, shot.id);
        deleteShot(shot.id);
        sleep(300);
      }
    }
    for (const file of set.files) {
      console.log("upload", set.type, path.basename(file));
      try {
        const up = uploadShot(setId, file);
        const done = waitComplete(up.id);
        console.log(" ", done);
        report.push({ job: job.name, set: set.type, file: path.basename(file), ...done });
      } catch (e) {
        console.log("  FAIL", e.message);
        report.push({ job: job.name, set: set.type, file: path.basename(file), error: e.message });
      }
    }
  }

  const build = latestValidBuild(job.appId, job.platform);
  console.log("latestValidBuild", build ? `${build.id} v=${build.attributes.version}` : "NONE");
  const currentBuild = api(`appStoreVersions/${job.versionId}/build`).data;
  if (build && !currentBuild) {
    try {
      attachBuild(job.versionId, build.id);
      console.log("attached build", build.id);
      report.push({ job: job.name, attachedBuild: build.id, version: build.attributes.version });
    } catch (e) {
      console.log("attach FAIL", e.message);
      report.push({ job: job.name, attachError: e.message, build: build.id });
    }
  }

  const after = api(`appStoreVersions/${job.versionId}`).data;
  const shotsOk = report.filter((r) => r.job === job.name && r.state === "COMPLETE").length;
  const hasBuild = Boolean(api(`appStoreVersions/${job.versionId}/build`).data);
  console.log("ready?", after.attributes?.appStoreState, "completeShots", shotsOk, "hasBuild", hasBuild);
  if (hasBuild && shotsOk > 0 && after.attributes?.appStoreState !== "WAITING_FOR_REVIEW") {
    try {
      const sub = submitVersion(job.appId, job.versionId, job.platform);
      console.log("SUBMIT", JSON.stringify(sub));
      report.push({ job: job.name, submit: sub });
    } catch (e) {
      console.log("SUBMIT_FAIL", e.message);
      report.push({ job: job.name, submitError: e.message });
    }
  }
}

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../.tmp/asc-submit/api-report.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(report, null, 2));
console.log("\nWrote", out);
