/**
 * Distinguishes the public marketing site (baytmiftah.com)
 * from the product application (app.baytmiftah.com).
 */

import { isDesktopWorkspaceApp, isDesktopWorkspaceBuild } from "./desktop-app";

export type SiteMode = "marketing" | "app";

function normalizeHost(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/^www\./, "");
}

/** Hostnames that should render the public marketing site (not the consumer app home). */
function isMarketingHostname(host: string): boolean {
  if (host === "baytmiftah.com") {
    return true;
  }

  if (host === "marketing.baytmiftah.com") {
    return true;
  }

  // Vercel project: baytmiftah-marketing (*.vercel.app preview + production URLs)
  if (host.includes("baytmiftah-marketing")) {
    return true;
  }

  // Primary Vercel preview URL — public marketing homepage at /
  if (host === "propertyhub-2-0.vercel.app") {
    return true;
  }

  return false;
}

export function resolveSiteMode(hostname?: string): SiteMode {
  const forced = import.meta.env.VITE_SITE_MODE?.trim().toLowerCase();
  if (forced === "marketing" || forced === "app") {
    return forced;
  }

  if (typeof window !== "undefined") {
    try {
      const params = new URLSearchParams(window.location.search);
      const urlMode = params.get("mode")?.trim().toLowerCase() || params.get("site")?.trim().toLowerCase();
      if (urlMode === "marketing" || urlMode === "app") {
        sessionStorage.setItem("baytmiftah_site_mode", urlMode);
        return urlMode;
      }
      const stored = sessionStorage.getItem("baytmiftah_site_mode") || localStorage.getItem("baytmiftah_site_mode");
      if (stored === "marketing" || stored === "app") {
        return stored;
      }
      if (window.location.pathname === "/marketing" || window.location.pathname.startsWith("/marketing/")) {
        return "marketing";
      }
    } catch {
      // ignore storage errors
    }
  }

  const host = normalizeHost(
    hostname ?? (typeof window !== "undefined" ? window.location.hostname : ""),
  );

  if (!host || host === "localhost" || host === "127.0.0.1") {
    return "app";
  }

  if (host.startsWith("app.")) {
    return "app";
  }

  if (isMarketingHostname(host)) {
    return "marketing";
  }

  return "app";
}

export function isMarketingSite(hostname?: string): boolean {
  if (isDesktopWorkspaceBuild() || isDesktopWorkspaceApp()) {
    return false;
  }
  return resolveSiteMode(hostname) === "marketing";
}

export function isAppSite(hostname?: string): boolean {
  return resolveSiteMode(hostname) === "app";
}

const MARKETING_PUBLIC_PREFIXES = [
  "/cinematic",
  "/marketing",
  "/about",
  "/careers",
  "/contact",
  "/docs",
  "/help",
  "/status",
  "/cancellation",
  "/explorer",
  "/privacy",
  "/terms",
  "/legal",
  "/complaint",
] as const;

/** Paths served on the marketing site (baytmiftah.com) with marketing chrome. */
export function isMarketingPublicPath(pathname: string): boolean {
  const path = pathname.split("?")[0]?.split("#")[0] || "/";
  if (path === "/" || path === "/marketing") return true;
  return MARKETING_PUBLIC_PREFIXES.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`),
  );
}
