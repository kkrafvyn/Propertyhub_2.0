#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../secrets/apple-store");
const KEY = fs.readFileSync(path.join(DIR, "AuthKey_G7JZUHPPV8.p8"));
const KID = "G7JZUHPPV8";
const ISS = "13882c7e-68ee-45a0-afa2-9e6890c1eaf3";

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString("base64url");
}

export function token() {
  const n = Math.floor(Date.now() / 1000);
  const s =
    b64url({ alg: "ES256", kid: KID, typ: "JWT" }) +
    "." +
    b64url({ iss: ISS, iat: n, exp: n + 600, aud: "appstoreconnect-v1" });
  return s + "." + crypto.sign("sha256", Buffer.from(s), { key: KEY, dsaEncoding: "ieee-p1363" }).toString("base64url");
}

export function api(pathname, { method = "GET", body, query } = {}) {
  const url = new URL(`https://api.appstoreconnect.apple.com/v1/${pathname.replace(/^\//, "")}`);
  if (query) {
    for (const [k, v] of Object.entries(query)) url.searchParams.set(k, String(v));
  }
  const args = ["--silent", "--show-error", "--max-time", "90", "-H", `Authorization: Bearer ${token()}`, url.toString()];
  if (body) {
    const tmp = path.join(DIR, `api-request-${process.pid}.json`);
    fs.writeFileSync(tmp, JSON.stringify(body), { mode: 0o600 });
    args.push("-X", method, "-H", "Content-Type: application/json", "--data-binary", `@${tmp}`);
  } else if (method !== "GET") {
    args.push("-X", method);
  }
  const raw = execFileSync("curl", args, { encoding: "utf8", maxBuffer: 20e6 });
  if (!raw) return {};
  const json = JSON.parse(raw);
  if (json.errors) {
    const err = new Error(JSON.stringify(json.errors));
    err.errors = json.errors;
    throw err;
  }
  return json;
}

export function md5file(file) {
  return crypto.createHash("md5").update(fs.readFileSync(file)).digest("hex");
}

export function uploadOperations(filePath, operations) {
  const buf = fs.readFileSync(filePath);
  for (const op of operations || []) {
    const chunk = buf.subarray(op.offset, op.offset + op.length);
    const tmp = path.join(DIR, `upload-part-${process.pid}-${op.offset}.bin`);
    fs.writeFileSync(tmp, chunk);
    const args = ["--silent", "--show-error", "--max-time", "120", "-X", op.method || "PUT", op.url, "--data-binary", `@${tmp}`];
    for (const [k, v] of Object.entries(op.requestHeaders || {})) {
      args.push("-H", `${k}: ${v}`);
    }
    execFileSync("curl", args, { encoding: "utf8", maxBuffer: 5e6 });
  }
}
