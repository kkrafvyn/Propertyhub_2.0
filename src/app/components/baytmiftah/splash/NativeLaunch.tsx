import { useCallback, useState, type ReactNode } from "react";
import { shouldShowLaunchSplash } from "../../../lib/baytmiftah/platform";
import { SplashScreen } from "./SplashScreen";

/** Keep the app booting underneath the launch animation, without accepting input. */
export function NativeLaunch({ children }: { children: ReactNode }) {
  const [native] = useState(shouldShowLaunchSplash);
  const [launching, setLaunching] = useState(native);
  const complete = useCallback(() => setLaunching(false), []);

  if (!native) return children;

  return (
    <>
      <div inert={launching || undefined} aria-hidden={launching || undefined}>{children}</div>
      {launching && <SplashScreen native skipIfSeen={false} onComplete={complete} />}
    </>
  );
}
