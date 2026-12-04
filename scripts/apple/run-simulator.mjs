#!/usr/bin/env node
/** Build, install and launch either native app without publishing fixtures. */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const variant = process.argv[2] || "consumer";
if (!["consumer", "workspace"].includes(variant)) throw new Error("Use consumer or workspace");
const developerDir = process.env.DEVELOPER_DIR || "/Applications/Xcode_26.3.app/Contents/Developer";
if (!fs.existsSync(path.join(developerDir, "usr/bin/xcodebuild"))) throw new Error("Set DEVELOPER_DIR to an installed Xcode Contents/Developer directory");
const env = { ...process.env, DEVELOPER_DIR: developerDir, MOBILE_SYNC_SKIP_PROVISION: "1", MOBILE_SYNC_COPY_ONLY: "1", VITE_ENABLE_DEMO_DATA: "false" };
const output = path.join(root, ".tmp", `simulator-${variant}`);
fs.mkdirSync(output, { recursive: true });
function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: "utf8", timeout: 20 * 60 * 1000, ...options });
  if (result.error || result.status !== 0) throw new Error(`${command} failed: ${result.error?.message || result.stderr || `exit ${result.status}`}`);
  return result.stdout;
}
const inventory = JSON.parse(run("xcrun", ["simctl", "list", "devices", "available", "--json"]));
const devices = Object.entries(inventory.devices).filter(([runtime]) => runtime.includes("iOS")).flatMap(([runtime, items]) => items.map(device => ({ ...device, runtime })));
const selected = process.env.SIMULATOR_UDID
  ? devices.find(device => device.udid === process.env.SIMULATOR_UDID)
  : devices.find(device => device.state === "Booted" && device.name.startsWith("iPhone")) || devices.find(device => device.name === "iPhone 16 Pro Max" && device.runtime.endsWith("18-1"));
if (!selected) throw new Error("Set SIMULATOR_UDID to an available iPhone or iPad simulator UUID");
console.log(`Using ${selected.name} (${selected.runtime}), Xcode at ${developerDir}`);
if (selected.state !== "Booted") run("xcrun", ["simctl", "boot", selected.udid]);
run("xcrun", ["simctl", "bootstatus", selected.udid, "-b"], { stdio: "inherit" });
if (!process.argv.includes("--skip-sync")) {
  run(process.execPath, ["scripts/mobile-sync.mjs", variant === "consumer" ? "consumer" : "business"], { stdio: "inherit" });
}
const iosDir = variant === "consumer" ? "ios" : "ios-business";
const bundleId = variant === "consumer" ? "com.baymiftah.app" : "com.baymiftah.workspace";
const buildLog = path.join(output, "build.log");
const fd = fs.openSync(buildLog, "w");
try {
  run("xcodebuild", ["-workspace", `${iosDir}/App/App.xcworkspace`, "-scheme", "App", "-configuration", "Debug", "-destination", `platform=iOS Simulator,id=${selected.udid}`, "-derivedDataPath", path.join(output, "DerivedData"), "-jobs", "2", "CODE_SIGNING_ALLOWED=NO", "build"], { stdio: ["ignore", fd, fd] });
} catch (error) {
  console.error(fs.readFileSync(buildLog, "utf8").split("\n").slice(-45).join("\n"));
  throw error;
} finally { fs.closeSync(fd); }
const app = path.join(output, "DerivedData/Build/Products/Debug-iphonesimulator/App.app");
run("xcrun", ["simctl", "install", selected.udid, app]);
run("xcrun", ["simctl", "launch", "--terminate-running-process", selected.udid, bundleId], { stdio: "inherit" });
const proof = { variant, simulator: selected.udid, runtime: selected.runtime, bundleId, app, buildLog, launchedAt: new Date().toISOString(), captureType: "simulator; not physical-device review evidence" };
fs.writeFileSync(path.join(output, "launch.json"), JSON.stringify(proof, null, 2));
console.log(`Launched ${bundleId}. Build proof: ${path.join(output, "launch.json")}`);
console.log(`Capture after the app finishes loading: DEVELOPER_DIR=${developerDir} xcrun simctl io ${selected.udid} screenshot ${path.join(output, "app.png")}`);
