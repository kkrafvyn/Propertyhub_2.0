import { Capacitor } from "@capacitor/core";
import { useAuth } from "../context/AuthContext";
import { isWorkspaceRole } from "../lib/baytmiftah/roles";
import { useIdleSessionTimeout } from "../hooks/useIdleSessionTimeout";
import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { RouteMonitoring } from "./RouteMonitoring";
import { MobileAppShell } from "../mobile/MobileAppShell";
import { MobileBiometricGate } from "../mobile/MobileBiometricGate";
import { MobileBottomNav } from "../mobile/MobileBottomNav";
import { MobileWorkspaceDock } from "../mobile/MobileWorkspaceDock";
import { useUserMarket } from "../context/MarketContext";
import { SurfaceProvider } from "../context/SurfaceContext";
import { CallProvider } from "../context/CallContext";
import { PHONE_MEDIA, TABLET_MEDIA } from "../lib/viewports";
import { isBusinessMobileApp } from "../../lib/mobile-app";
import { isElectron } from "../../lib/surface-detection";
import { isDesktopWorkspaceApp, isDesktopWorkspaceBuild } from "../../lib/desktop-app";
import {
  isDesktopConsumerOnlyRoute,
  resolveDesktopProfessionalHome,
} from "../../lib/desktop-routing";
import { AdminDesktopShell } from "../shells/AdminDesktopShell";
import { DesktopNavigationBridge } from "./DesktopNavigationBridge";
import { DesktopProfessionalGateway } from "./DesktopProfessionalGateway";
import { isMarketingSite, isMarketingPublicPath } from "../../lib/site-mode";
import { RouteExperience } from "./RouteExperience";

const MarketingHome = lazy(() => import("../pages/marketing/MarketingHome").then((module) => ({ default: module.MarketingHome })));
const MarketingSiteFrame = lazy(() => import("../components/marketing/MarketingSiteFrame").then((module) => ({ default: module.MarketingSiteFrame })));
const LocationOnboarding = lazy(() => import("./onboarding/LocationOnboarding").then((module) => ({ default: module.LocationOnboarding })));
const CookieConsentBanner = lazy(() => import("./legal/CookieConsentBanner").then((module) => ({ default: module.CookieConsentBanner })));
const BaytMiftahAIPanel = lazy(() => import("./ux/BaytMiftahAIPanel").then((module) => ({ default: module.BaytMiftahAIPanel })));
const PolicyUpdateBanner = lazy(() => import("./legal/PolicyUpdateBanner").then((module) => ({ default: module.PolicyUpdateBanner })));
const CallModal = lazy(() => import("./communication/CallModal").then((module) => ({ default: module.CallModal })));
const IncomingCallBanner = lazy(() => import("./communication/IncomingCallBanner").then((module) => ({ default: module.IncomingCallBanner })));
const ActiveCallBar = lazy(() => import("./communication/ActiveCallBar").then((module) => ({ default: module.ActiveCallBar })));
const NewUserTutorial = lazy(() => import("./onboarding/NewUserTutorial").then((module) => ({ default: module.NewUserTutorial })));
const GettingStartedChecklist = lazy(() => import("./onboarding/NewUserTutorial").then((module) => ({ default: module.GettingStartedChecklist })));

function useViewportFlags() {
  const [flags, setFlags] = useState(() => {
    if (typeof window === "undefined") {
      return { isPhone: false, isTablet: false };
    }
    return {
      isPhone: window.matchMedia(PHONE_MEDIA).matches,
      isTablet: window.matchMedia(TABLET_MEDIA).matches,
    };
  });

  useEffect(() => {
    const phoneQuery = window.matchMedia(PHONE_MEDIA);
    const tabletQuery = window.matchMedia(TABLET_MEDIA);

    const update = () => {
      setFlags({
        isPhone: phoneQuery.matches,
        isTablet: tabletQuery.matches,
      });
    };

    update();
    phoneQuery.addEventListener("change", update);
    tabletQuery.addEventListener("change", update);

    return () => {
      phoneQuery.removeEventListener("change", update);
      tabletQuery.removeEventListener("change", update);
    };
  }, []);

  return flags;
}

function isConsumerRoute(pathname: string) {
  return (
    pathname === "/" ||
    pathname.startsWith("/search") ||
    pathname.startsWith("/property/") ||
    pathname.startsWith("/compare") ||
    pathname.startsWith("/explorer") ||
    pathname.startsWith("/app")
  );
}

function shouldSkipOnboarding(pathname: string) {
  if (isMarketingPublicPath(pathname)) {
    return true;
  }
  return (
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/reset-password") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/workspace") ||
    pathname.startsWith("/enrollment") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/privacy") ||
    pathname.startsWith("/terms") ||
    pathname.startsWith("/legal") ||
    pathname.startsWith("/help") ||
    pathname.startsWith("/safety") ||
    pathname.startsWith("/cancellation") ||
    pathname.startsWith("/about") ||
    pathname.startsWith("/careers") ||
    pathname.startsWith("/contact") ||
    pathname.startsWith("/complaint") ||
    pathname.startsWith("/sitemap") ||
    pathname.startsWith("/checkout") ||
    pathname.startsWith("/search") ||
    pathname.startsWith("/property/") ||
    pathname.startsWith("/compare") ||
    pathname.startsWith("/explorer")
  );
}

export function Root() {
  const location = useLocation();
  const { isPhone, isTablet } = useViewportFlags();
  const isMobileLayout = isPhone || isTablet;
  const { role, profile, user } = useAuth();
  const { ready: marketReady, onboardingComplete } = useUserMarket();
  useIdleSessionTimeout(Boolean(user));

  const showAdminDesktopShell = isElectron() && location.pathname.startsWith("/admin");
  const isDesktopApp = isDesktopWorkspaceApp();

  // Packaged desktop only — do not treat Electron-UA browsers (e.g. IDE webviews)
  // as the workspace app when the host is the public marketing site.
  if (
    isDesktopApp &&
    isDesktopWorkspaceBuild() &&
    isDesktopConsumerOnlyRoute(location.pathname) &&
    !(isMarketingSite() && isMarketingPublicPath(location.pathname))
  ) {
    const target = user ? resolveDesktopProfessionalHome(user, profile) : "/login";
    const current = `${location.pathname}${location.search}`;
    if (target !== current) {
      return (
        <>
          <DesktopNavigationBridge />
          <DesktopProfessionalGateway>
            <Navigate to={target} replace />
          </DesktopProfessionalGateway>
        </>
      );
    }
  }

  if (marketReady && !onboardingComplete && !shouldSkipOnboarding(location.pathname)) {
    return (
      <>
        {isElectron() ? <DesktopNavigationBridge /> : null}
        <Suspense fallback={null}><LocationOnboarding /></Suspense>
      </>
    );
  }

  if (Capacitor.isNativePlatform() && isBusinessMobileApp() && location.pathname === "/") {
    return <Navigate to="/workspace" replace />;
  }

  if (
    location.pathname === "/cinematic" ||
    location.pathname === "/marketing" ||
    (isMarketingSite() && isMarketingPublicPath(location.pathname))
  ) {
    return (
      <>
        <RouteExperience />
        <Suspense fallback={null}>
          <MarketingSiteFrame
            immersive={location.pathname === "/cinematic"}
            home={
              location.pathname === "/" || location.pathname === "/marketing" ? (
                <Suspense fallback={null}><MarketingHome /></Suspense>
              ) : undefined
            }
          />
        </Suspense>
      </>
    );
  }

  if (isMobileLayout && location.pathname === "/" && !isBusinessMobileApp()) {
    return (
      <SurfaceProvider>
        <CallProvider>
          <MobileBiometricGate>
            <div className="mobile-bolt min-h-[100dvh] bg-bolt-bg has-mobile-tab-bar">
              <RouteExperience />
              {isElectron() ? <DesktopNavigationBridge /> : null}
              <RouteMonitoring />
              <Suspense fallback={null}><PolicyUpdateBanner /></Suspense>
              <MobileAppShell />
              <Suspense fallback={null}>
                <BaytMiftahAIPanel />
                <CookieConsentBanner />
                <CallModal />
                <IncomingCallBanner />
                <ActiveCallBar />
                <NewUserTutorial />
              </Suspense>
            </div>
          </MobileBiometricGate>
        </CallProvider>
      </SurfaceProvider>
    );
  }

  const onConsumerRoute = isConsumerRoute(location.pathname);
  // Tablet layouts retain the full portal navigation. Rendering the phone tab
  // bar and workspace dock there duplicates navigation and can cover page
  // content (notably on security and settings screens).
  const showBottomNav = onConsumerRoute && isPhone && !isBusinessMobileApp();
  const showWorkspaceDock = showBottomNav && Boolean(user) && isWorkspaceRole(role);

  const shellClass = [
    "mobile-bolt min-h-[100dvh] bg-bolt-bg",
    showBottomNav ? "has-mobile-tab-bar" : "",
    showWorkspaceDock ? "has-workspace-dock" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <SurfaceProvider>
      <CallProvider>
        <MobileBiometricGate>
          <div className={shellClass}>
            <RouteExperience />
            {isElectron() ? <DesktopNavigationBridge /> : null}
            <RouteMonitoring />
            <Suspense fallback={null}><PolicyUpdateBanner /></Suspense>
            {showAdminDesktopShell ? (
              <AdminDesktopShell>
                <Outlet />
              </AdminDesktopShell>
            ) : (
              <DesktopProfessionalGateway>
                <Outlet />
              </DesktopProfessionalGateway>
            )}
            {!isDesktopApp && showWorkspaceDock ? <MobileWorkspaceDock /> : null}
            {!isDesktopApp && showBottomNav ? <MobileBottomNav variant="phone" /> : null}
            <Suspense fallback={null}>
              {!isDesktopApp ? <BaytMiftahAIPanel /> : null}
              {!isDesktopApp ? <CookieConsentBanner /> : null}
              <CallModal />
              <IncomingCallBanner />
              <ActiveCallBar />
              {!isDesktopApp ? <NewUserTutorial /> : null}
              {!isDesktopApp ? <GettingStartedChecklist /> : null}
            </Suspense>
          </div>
        </MobileBiometricGate>
      </CallProvider>
    </SurfaceProvider>
  );
}
