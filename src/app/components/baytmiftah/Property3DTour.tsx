import { useEffect, useRef, useState } from "react";
import {
  Box,
  ExternalLink,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
} from "lucide-react";
import { normalizeMatterportTourUrl } from "../../../lib/virtual-tour";

type TourProps = {
  tourUrl?: string | null;
  propertyName: string;
  coverImage?: string;
  sectionId?: string;
};

export function Property3DTour({ tourUrl, ...props }: TourProps) {
  const safeUrl = normalizeMatterportTourUrl(tourUrl);
  if (!safeUrl) return null;
  return <TourViewer key={safeUrl} safeUrl={safeUrl} {...props} />;
}

function TourViewer(
  { safeUrl, propertyName, coverImage, sectionId = "property-3d-tour" }: {
    safeUrl: string;
    propertyName: string;
    coverImage?: string;
    sectionId?: string;
  },
) {
  const [loaded, setLoaded] = useState(false);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const start = () => {
    setFrameLoaded(false);
    setSlow(false);
    setFailed(false);
    setLoaded(true);
  };
  const stop = () => {
    if (document.fullscreenElement === stage.current) {
      void document.exitFullscreen?.().catch(() => {});
    }
    restoreFocus.current = true;
    setLoaded(false);
    setFullscreenError(false);
  };
  useEffect(() => {
    if (!loaded && restoreFocus.current) {
      startButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [loaded]);
  useEffect(() => {
    if (!loaded || frameLoaded || failed) return;
    const timer = setTimeout(() => setSlow(true), 15000);
    return () => clearTimeout(timer);
  }, [loaded, frameLoaded, failed]);
  useEffect(() => {
    const element = frame.current;
    if (!loaded || failed || !element) return;
    const unavailable = () => setFailed(true);
    element.addEventListener("error", unavailable);
    return () => element.removeEventListener("error", unavailable);
  }, [loaded, failed]);
  useEffect(() => {
    const changed = () =>
      setFullscreen(
        Boolean(stage.current && document.fullscreenElement === stage.current),
      );
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const expand = async () => {
    setFullscreenError(false);
    try {
      if (fullscreen) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) {
        await stage.current.requestFullscreen();
      } else setFullscreenError(true);
    } catch {
      setFullscreenError(true);
    }
  };

  return (
    <section
      id={sectionId}
      aria-label="Interactive property 3D tour"
      className="scroll-mt-24 rounded-3xl border border-surface-border bg-surface p-4 shadow-sm sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Box className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-xl font-semibold text-ink">Explore in 3D</h2>
          </div>
        </div>
        <a
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-surface-border px-4 text-sm font-semibold text-primary hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-primary"
          href={safeUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Open full tour <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </div>
      {loaded
        ? (
          <div ref={stage} className="relative rounded-2xl bg-surface p-1">
            {!failed && (
              <iframe
                ref={frame}
                title={`Interactive 3D tour of ${propertyName}`}
                src={safeUrl}
                loading="lazy"
                allow="fullscreen; xr-spatial-tracking; accelerometer; gyroscope"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-pointer-lock"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                onLoad={() => {
                  setFrameLoaded(true);
                  setSlow(false);
                }}
                className={`${
                  fullscreen
                    ? "h-[calc(100dvh-6rem)]"
                    : "aspect-[4/5] sm:aspect-video"
                } w-full rounded-2xl border border-surface-border bg-surface-subtle`}
              />
            )}
            {!frameLoaded && !failed && (
              <p
                role="status"
                className="mt-2 flex items-center gap-2 text-xs text-ink-secondary"
              >
                <Loader2
                  className="h-4 w-4 animate-spin"
                  aria-hidden="true"
                />Connecting to the tour…
              </p>
            )}
            {(failed || slow) && (
              <p
                role="status"
                className="rounded-xl bg-secondary p-3 text-sm text-ink-secondary"
              >
                {failed
                  ? "The embedded tour could not load."
                  : "The tour is taking longer to connect."}{" "}
                Open the full tour instead.
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {!failed && (
                <button
                  type="button"
                  onClick={() => void expand()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-surface-border px-3 text-sm text-ink-secondary hover:bg-surface-hover"
                >
                  {fullscreen
                    ? <Minimize2 className="h-4 w-4" aria-hidden="true" />
                    : <Maximize2 className="h-4 w-4" aria-hidden="true" />}
                  {fullscreen ? "Exit fullscreen" : "Expand tour"}
                </button>
              )}
              <button
                type="button"
                onClick={stop}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-surface-border px-3 text-sm text-ink-secondary hover:bg-surface-hover"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" /> Stop tour
              </button>
              {failed && (
                <button
                  type="button"
                  className="min-h-11 rounded-lg bg-primary px-3 text-sm text-primary-foreground"
                  onClick={start}
                >
                  Try again
                </button>
              )}
              {fullscreen && (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center px-3 text-sm text-primary underline"
                >
                  Open full tour
                </a>
              )}
            </div>
            {fullscreenError && (
              <p role="status" className="mt-2 text-xs text-ink-secondary">
                Fullscreen is unavailable here. Open the full tour instead.
              </p>
            )}
          </div>
        )
        : (
          <div className="relative isolate flex aspect-[4/3] flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl bg-surface-subtle p-6 text-center sm:aspect-[16/7]">
            {coverImage && (
              <>
                <img
                  src={coverImage}
                  alt=""
                  loading="lazy"
                  className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover"
                />
                <div className="absolute inset-0 -z-10 bg-surface/90" />
              </>
            )}
            <Box className="h-10 w-10 text-primary" aria-hidden="true" />
            <p className="max-w-sm text-sm text-ink-secondary">
              Hosted by Matterport.
            </p>
            <button
              ref={startButton}
              type="button"
              onClick={start}
              className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <Maximize2 className="h-4 w-4" aria-hidden="true" /> Start 3D tour
            </button>
          </div>
        )}
    </section>
  );
}
