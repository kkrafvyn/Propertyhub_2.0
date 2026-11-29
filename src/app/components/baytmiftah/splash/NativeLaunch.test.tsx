import { act, useEffect } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../lib/baytmiftah/platform", () => ({
  isNativeApp: vi.fn(() => true),
  shouldShowLaunchSplash: vi.fn(() => true),
}));
vi.mock("../../../lib/baytmiftah/capacitor-init", () => ({ hideNativeSplash: vi.fn(async () => {}) }));
vi.mock("../../../../lib/mobile-app", () => ({ isBusinessMobileApp: vi.fn(() => false) }));

import { shouldShowLaunchSplash } from "../../../lib/baytmiftah/platform";
import { hideNativeSplash } from "../../../lib/baytmiftah/capacitor-init";
import { isBusinessMobileApp } from "../../../../lib/mobile-app";
import { NativeLaunch } from "./NativeLaunch";
import { SplashScreen } from "./SplashScreen";

describe("mobile launch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(shouldShowLaunchSplash).mockReturnValue(true);
    vi.mocked(isBusinessMobileApp).mockReturnValue(false);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
    sessionStorage.clear();
  });
  afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

  it("boots the app underneath and keeps it mounted when the animation finishes", async () => {
    const mounted = vi.fn();
    function App() { useEffect(mounted, []); return <button>Find a home</button>; }
    render(<NativeLaunch><App /></NativeLaunch>);
    const content=screen.getByText("Find a home").parentElement!;
    expect(content.hasAttribute("inert")).toBe(true);
    expect(screen.getByRole("img", { name: "BaytMiftah is opening" })).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(2400); });
    expect(hideNativeSplash).toHaveBeenCalled();
    expect(screen.queryByRole("img")).toBeNull();
    expect(content.hasAttribute("inert")).toBe(false);
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it("does not delay a regular browser visit", () => {
    vi.mocked(shouldShowLaunchSplash).mockReturnValue(false);
    render(<NativeLaunch><button>Search</button></NativeLaunch>);
    expect(screen.getByRole("button", {name:"Search"})).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(hideNativeSplash).not.toHaveBeenCalled();
  });

  it("shows the Workspace identity and plays again after a fresh launch", () => {
    vi.mocked(isBusinessMobileApp).mockReturnValue(true);
    sessionStorage.setItem("baytmiftah.splash.seen", "1");
    render(<NativeLaunch><div>Workspace home</div></NativeLaunch>);
    expect(screen.getByRole("img", {name:"BaytMiftah Workspace is opening"})).toBeTruthy();
    expect(screen.getByText("Workspace")).toBeTruthy();
  });

  it("finishes quickly for reduced motion and completes only once", async () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    const complete=vi.fn();
    render(<SplashScreen native onComplete={complete} />);
    await act(async () => { vi.advanceTimersByTime(150); });
    expect(complete).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("cleans up the exit timer if the launch screen unmounts", async () => {
    const complete=vi.fn();
    const {unmount}=render(<SplashScreen native durationMs={100} onComplete={complete} />);
    await act(async () => { vi.advanceTimersByTime(100); });
    unmount();
    await act(async () => { vi.advanceTimersByTime(1000); });
    expect(complete).not.toHaveBeenCalled();
  });
});
