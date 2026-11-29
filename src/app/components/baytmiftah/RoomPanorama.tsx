import { useEffect, useRef, useState } from "react";
import { Button } from "../ui/Button";
import "pannellum/build/pannellum.css";

type Viewer = {
  destroy: () => void;
  resize: () => void;
  on: (event: string, callback: () => void) => void;
  getYaw: () => number;
  setYaw: (value: number, animated: boolean) => void;
  getHfov: () => number;
  setHfov: (value: number, animated: boolean) => void;
};
type Pannellum = {
  viewer: (element: HTMLElement, config: Record<string, unknown>) => Viewer;
};
export default function RoomPanorama(
  { url, label }: { url: string; label: string },
) {
  const container = useRef<HTMLDivElement>(null),
    viewer = useRef<Viewer | null>(null);
  const [error, setError] = useState(false),
    [ready, setReady] = useState(false),
    [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    setError(false);
    setReady(false);
    void import("pannellum").then(() => {
      if (!active || !container.current) return;
      const api = (window as unknown as { pannellum: Pannellum }).pannellum;
      const instance = api.viewer(container.current, {
        type: "equirectangular",
        panorama: url,
        autoLoad: true,
        showControls: false,
        autoRotate: false,
        orientationOnByDefault: false,
        escapeHTML: true,
        ignoreGPanoXMP: true,
        mouseZoom: "fullscreenonly",
        hfov: 100,
        crossOrigin: "anonymous",
      });
      viewer.current = instance;
      instance.on("load", () => {
        if (active) setReady(true);
      });
      instance.on("error", () => {
        if (active) setError(true);
      });
    }).catch(() => {
      if (active) setError(true);
    });
    const observer = new ResizeObserver(() => viewer.current?.resize());
    if (container.current) observer.observe(container.current);
    return () => {
      active = false;
      observer.disconnect();
      viewer.current?.destroy();
      viewer.current = null;
    };
  }, [url, version]);
  return (
    <div className="relative h-full min-h-80">
      <div
        ref={container}
        tabIndex={0}
        role="img"
        aria-label={`360° view of ${label}`}
        className="h-full min-h-80 rounded-xl bg-black"
      />
      {!ready && !error && (
        <p
          role="status"
          className="absolute left-4 top-4 rounded-lg bg-black/70 px-3 py-2 text-sm text-white"
        >
          Loading room…
        </p>
      )}
      {error
        ? (
          <div
            role="alert"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-surface p-5"
          >
            <p>Could not load this 360° photo.</p>
            <Button
              type="button"
              variant="outline"
              onClick={() => setVersion((value) => value + 1)}
            >
              Retry 360° view
            </Button>
          </div>
        )
        : ready && (
          <div className="absolute bottom-3 right-3 flex flex-wrap gap-1 rounded-lg bg-surface p-1">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Look left"
              onClick={() =>
                viewer.current?.setYaw(viewer.current.getYaw() - 30, false)}
            >
              ←
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Look right"
              onClick={() =>
                viewer.current?.setYaw(viewer.current.getYaw() + 30, false)}
            >
              →
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Zoom in"
              onClick={() =>
                viewer.current?.setHfov(
                  Math.max(50, viewer.current.getHfov() - 15),
                  false,
                )}
            >
              +
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              aria-label="Zoom out"
              onClick={() =>
                viewer.current?.setHfov(
                  Math.min(120, viewer.current.getHfov() + 15),
                  false,
                )}
            >
              −
            </Button>
          </div>
        )}
    </div>
  );
}
