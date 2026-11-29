import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Outlet } from "react-router";
import { setMarketingThemeLocked } from "../../../lib/marketing-theme-lock";
import { RouteMonitoring } from "../RouteMonitoring";
import { SurfaceProvider } from "../../context/SurfaceContext";
import { MarketingShell } from "./MarketingShell";
import { EDITORIAL_NAV_LINKS } from "./editorial/editorial-nav";
import "./editorial/marketing-editorial.css";

const CookieConsentBanner = lazy(() => import("../legal/CookieConsentBanner").then((module) => ({ default: module.CookieConsentBanner })));
const PolicyUpdateBanner = lazy(() => import("../legal/PolicyUpdateBanner").then((module) => ({ default: module.PolicyUpdateBanner })));

export function MarketingSiteFrame({ home, immersive = false }: { home?: ReactNode; immersive?: boolean }) {
  useEffect(() => {
    setMarketingThemeLocked(true);
    return () => setMarketingThemeLocked(false);
  }, []);

  return (
    <SurfaceProvider>
      <RouteMonitoring />
      <Suspense fallback={null}><PolicyUpdateBanner /></Suspense>
      {immersive ? <Outlet /> : <MarketingShell editorial={Boolean(home)} navLinks={home ? EDITORIAL_NAV_LINKS : undefined}>
        {home ?? (
          <div className="mk-subpage">
            <Outlet />
          </div>
        )}
      </MarketingShell>}
      <Suspense fallback={null}><CookieConsentBanner /></Suspense>
    </SurfaceProvider>
  );
}
