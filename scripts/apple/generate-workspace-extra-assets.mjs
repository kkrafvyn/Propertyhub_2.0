#!/usr/bin/env node
/**
 * Generate 4 extra iPhone 6.3" screenshots (1179×2556) plus a universal
 * creative asset (5244×2950 PNG) matching Apple's Sketch template canvas:
 * https://developer.apple.com/go/?id=sketch-creative-assets-templates
 *
 * Universal safe area (storeheader measurements of Apple's template):
 *   1402 × 962 at (1921, 660) on a 5244 × 2950 canvas.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "url";
import { chromium } from "playwright";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const assetsRoot = path.resolve(root, "../apple-store-assets");
const out63 = path.join(assetsRoot, "workspace/upload-ready/iphone-63-screenshots");
const outCreative = path.join(assetsRoot, "workspace/upload-ready/creative-assets");
const iconPath = path.join(assetsRoot, "workspace/app-store-icon-1024.png");

const SHOTS = [
  {
    file: "07-leads-pipeline.jpg",
    tag: "Leads",
    headline: "Move enquiries through your pipeline.",
    role: "Property manager",
    title: "Leads",
    kpis: [
      ["New", "12"],
      ["Viewing", "5"],
      ["Offer", "3"],
      ["Won", "8"],
    ],
    rows: [
      ["Ama Mensah · East Legon 2BR", "Viewing booked · today 3:00 PM"],
      ["Kojo Asante · Airport Hills", "Offer in review"],
      ["Efua Boateng · Cantonments", "New enquiry · WhatsApp"],
    ],
    tabs: ["Overview", "Leads", "Listings", "Tasks"],
    on: 1,
  },
  {
    file: "08-listings.jpg",
    tag: "Listings",
    headline: "Publish and manage your listings.",
    role: "Property manager",
    title: "Listings",
    kpis: [
      ["Live", "24"],
      ["Draft", "4"],
      ["Views", "1.2k"],
      ["Enquiries", "37"],
    ],
    rows: [
      ["2BR apartment · East Legon", "For rent · Live"],
      ["3BR townhouse · Cantonments", "For sale · Live"],
      ["Studio · Airport Residential", "Draft · media check"],
    ],
    tabs: ["Overview", "Leads", "Listings", "Tasks"],
    on: 2,
  },
  {
    file: "09-maintenance.jpg",
    tag: "Maintenance",
    headline: "Dispatch work orders from mobile.",
    role: "Operations",
    title: "Dispatch",
    kpis: [
      ["Open", "9"],
      ["In progress", "4"],
      ["SLA", "On track"],
      ["Vendors", "6"],
    ],
    rows: [
      ["AC repair · Block B unit 12", "Assigned · Kojo Electricals"],
      ["Leak · East Legon 2BR", "Parts ordered"],
      ["Gate motor · Cantonments", "Scheduled tomorrow"],
    ],
    tabs: ["Overview", "Leases", "Maintenance", "Leads"],
    on: 2,
  },
  {
    file: "10-leases.jpg",
    tag: "Leases",
    headline: "Track applications and renewals.",
    role: "Operations",
    title: "Leases",
    kpis: [
      ["Active", "41"],
      ["Renewing", "6"],
      ["Applications", "3"],
      ["Expiring", "2"],
    ],
    rows: [
      ["Unit 4B · 12-month renewal", "Signature pending"],
      ["Cantonments townhouse", "Application · KYC complete"],
      ["East Legon 2BR", "Expires 15 Dec"],
    ],
    tabs: ["Overview", "Leases", "Maintenance", "Leads"],
    on: 1,
  },
];

function shotHtml(shot) {
  const kpis = shot.kpis
    .map(([k, v]) => `<div class="kpi"><span>${k}</span><strong>${v}</strong></div>`)
    .join("");
  const rows = shot.rows
    .map(([t, s]) => `<div class="row">${t}<small>${s}</small></div>`)
    .join("");
  const tabs = shot.tabs
    .map((t, i) => `<span class="${i === shot.on ? "on" : ""}">${t}</span>`)
    .join("");
  return `<!doctype html>
<html><head><meta charset="utf-8">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1179px;height:2556px;overflow:hidden;
  background:radial-gradient(ellipse at 50% 8%, #243d32 0%, #0d1913 55%);
  font-family:"Segoe UI",system-ui,sans-serif}
.stage{display:flex;flex-direction:column;align-items:center;padding-top:220px;height:100%}
.tag{color:#f0a18b;font-size:28px;letter-spacing:.14em;text-transform:uppercase;font-weight:700;margin-bottom:24px}
.headline{color:#f5f1e8;font-family:Georgia,serif;font-size:56px;text-align:center;line-height:1.15;max-width:980px;margin-bottom:64px}
.iphone{position:relative;width:520px;height:1128px;border-radius:72px;
  background:linear-gradient(145deg,#3a3a3c,#1c1c1e);padding:16px;
  box-shadow:0 48px 96px rgba(0,0,0,.55),inset 0 0 0 2px rgba(255,255,255,.08)}
.iphone:before{content:"";position:absolute;top:22px;left:50%;transform:translateX(-50%);
  width:156px;height:42px;background:#0a0a0a;border-radius:22px;z-index:20}
.screen{position:relative;width:100%;height:100%;border-radius:56px;overflow:hidden;background:#17291e;color:#f5f1e8}
.status{height:56px;display:flex;align-items:flex-end;justify-content:center;padding-bottom:8px;font-size:17px;font-weight:600}
.app-header{padding:12px 20px;font-size:15px;letter-spacing:.12em;text-transform:uppercase;color:#f0a18b;font-weight:700}
.app-title{padding:0 20px 16px;font-size:34px;font-weight:700;font-family:Georgia,serif}
.kpi-row{display:flex;gap:12px;padding:0 20px 18px;flex-wrap:wrap}
.kpi{flex:1 1 42%;background:#0d1913;border:1px solid #344a3b;border-radius:14px;padding:16px}
.kpi span{display:block;font-size:13px;color:#bdc9c0;text-transform:uppercase;letter-spacing:.08em}
.kpi strong{font-size:28px;margin-top:8px;display:block}
.row{margin:0 20px 12px;background:#0d1913;border:1px solid #344a3b;border-radius:14px;padding:16px 18px;font-size:18px}
.row small{display:block;color:#bdc9c0;font-size:14px;margin-top:6px}
.tabs{position:absolute;bottom:0;left:0;right:0;height:88px;background:#0d1913;border-top:1px solid #344a3b;
  display:flex;justify-content:space-around;align-items:center;font-size:13px;color:#bdc9c0;padding-bottom:12px;text-align:center}
.tabs .on{color:#f0a18b;font-weight:700}
.label{margin-top:36px;color:#bdc9c0;font-size:22px}
</style></head>
<body>
  <div class="stage">
    <p class="tag">${shot.tag}</p>
    <h1 class="headline">${shot.headline}</h1>
    <div class="iphone"><div class="screen">
      <div class="status">9:41</div>
      <div class="app-header">${shot.role}</div>
      <div class="app-title">${shot.title}</div>
      <div class="kpi-row">${kpis}</div>
      ${rows}
      <div class="tabs">${tabs}</div>
    </div></div>
    <p class="label">iPhone · BaytMiftah Workspace</p>
  </div>
</body></html>`;
}

function universalHtml(iconDataUri) {
  return `<!doctype html>
<html><head><meta charset="utf-8">
<style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:5244px;height:2950px;overflow:hidden;background:#0d1913;font-family:"Segoe UI",system-ui,sans-serif}
.bg{position:absolute;inset:0;background:
  radial-gradient(ellipse at 50% 28%, #2a4a3a 0%, #0d1913 58%)}
.safe{position:absolute;left:1921px;top:660px;width:1402px;height:962px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.icon{width:220px;height:220px;border-radius:48px;margin-bottom:48px}
.kicker{color:#f0a18b;font-size:36px;letter-spacing:.16em;text-transform:uppercase;font-weight:700;margin-bottom:28px}
.title{color:#f5f1e8;font-family:Georgia,serif;font-size:92px;line-height:1.1;margin-bottom:28px}
.sub{color:#d5ddd8;font-size:42px;line-height:1.35;max-width:1280px}
</style></head>
<body>
  <div class="bg"></div>
  <div class="safe">
    <img class="icon" src="${iconDataUri}" alt="">
    <p class="kicker">Property workspace</p>
    <h1 class="title">Listings, leads, and deals</h1>
    <p class="sub">One workspace for your property business.</p>
  </div>
</body></html>`;
}

async function renderHtml(page, html, width, height) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: "load" });
  await page.waitForTimeout(200);
  return page.screenshot({ type: "png", clip: { x: 0, y: 0, width, height } });
}

async function main() {
  await fs.mkdir(out63, { recursive: true });
  await fs.mkdir(outCreative, { recursive: true });
  const iconBuf = await fs.readFile(iconPath);
  const iconDataUri = `data:image/png;base64,${iconBuf.toString("base64")}`;

  const browser = await chromium.launch({ headless: true, channel: "chrome" });
  const page = await browser.newPage();
  try {
    for (const shot of SHOTS) {
      const png = await renderHtml(page, shotHtml(shot), 1179, 2556);
      const dest = path.join(out63, shot.file);
      await sharp(png)
        .flatten({ background: "#0d1913" })
        .jpeg({ quality: 92, mozjpeg: true, chromaSubsampling: "4:4:4" })
        .toFile(dest);
      const meta = await sharp(dest).metadata();
      console.log(`wrote ${shot.file} ${meta.width}x${meta.height}`);
    }

    const uniPng = await renderHtml(page, universalHtml(iconDataUri), 5244, 2950);
    const uniOut = path.join(outCreative, "universal-header-search-5244x2950.png");
    await sharp(uniPng).png({ compressionLevel: 9 }).toFile(uniOut);
    const meta = await sharp(uniOut).metadata();
    if (meta.hasAlpha) throw new Error("universal asset must not have alpha");
    console.log(`wrote ${path.relative(assetsRoot, uniOut)} ${meta.width}x${meta.height} alpha=${meta.hasAlpha}`);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
