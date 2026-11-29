import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize2 } from "lucide-react";
import { Button } from "../ui/Button";
import { isRoomImageUrl, type RoomTourScene } from "../../../lib/room-tour";
const RoomPanorama = lazy(() => import("./RoomPanorama"));

export function PropertyRoomTour(
  { scenes, preview = false }: { scenes: RoomTourScene[]; preview?: boolean },
) {
  const allowed = scenes.filter((scene) => isRoomImageUrl(scene.url, preview));
  if (!allowed.length) return null;
  return (
    <RoomTourViewer
      key={allowed.map((scene) => scene.id).join(",")}
      scenes={allowed}
      preview={preview}
    />
  );
}
function RoomTourViewer(
  { scenes, preview }: { scenes: RoomTourScene[]; preview: boolean },
) {
  const [index, setIndex] = useState(0),
    [started, setStarted] = useState(preview),
    [failed, setFailed] = useState(false),
    [fullscreenError, setFullscreenError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const stage = useRef<HTMLDivElement>(null), scene = scenes[index];
  useEffect(() => setFailed(false), [scene.id, scene.url]);
  useEffect(() => {
    const changed = () =>
      setFullscreen(
        Boolean(stage.current && document.fullscreenElement === stage.current),
      );
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);
  const expand = async () => {
    try {
      if (stage.current?.requestFullscreen) {
        await stage.current.requestFullscreen();
      } else setFullscreenError(true);
    } catch {
      setFullscreenError(true);
    }
  };
  return (
    <section
      id={preview ? undefined : "property-room-tour"}
      aria-label="Property room walkthrough"
      className="min-w-0 scroll-mt-24 space-y-3 rounded-2xl border border-surface-border bg-surface p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Room walkthrough</h2>
        <span className="text-xs text-muted-foreground">
          {scenes.length} {scenes.length === 1 ? "room" : "rooms"}
        </span>
      </div>
      {!started
        ? (
          <div className="flex aspect-video items-center justify-center rounded-xl bg-surface-subtle">
            <Button type="button" onClick={() => setStarted(true)}>
              Start walkthrough
            </Button>
          </div>
        )
        : (
          <>
            <div
              ref={stage}
              className="relative aspect-[4/3] min-h-80 w-full min-w-0 overflow-hidden rounded-xl bg-surface-subtle sm:aspect-video [&:fullscreen]:h-screen [&:fullscreen]:w-screen"
            >
              <div className="absolute inset-0">
                {scene.projection === "equirectangular"
                  ? (
                    <Suspense
                      fallback={
                        <p role="status" className="p-4 text-sm">
                          Loading 360° view…
                        </p>
                      }
                    >
                      <RoomPanorama
                        key={scene.id}
                        url={scene.url}
                        label={scene.label}
                      />
                    </Suspense>
                  )
                  : failed
                  ? (
                    <div
                      role="alert"
                      className="flex h-full flex-col items-center justify-center gap-3"
                    >
                      <p>Could not load this room.</p>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setFailed(false)}
                      >
                        Retry room
                      </Button>
                    </div>
                  )
                  : (
                    <img
                      key={scene.url}
                      src={scene.url}
                      alt={scene.label}
                      onError={() => setFailed(true)}
                      className="h-full w-full rounded-xl object-contain"
                    />
                  )}
              </div>
              <div className="absolute left-3 top-3 rounded-lg bg-surface/95 px-3 py-2 text-sm font-medium">
                {scene.label}
                {scene.projection === "equirectangular" ? " · 360°" : ""}
              </div>
              {fullscreen && (
                <Button
                  type="button"
                  variant="outline"
                  className="absolute right-3 top-3 bg-surface"
                  onClick={() =>
                    void document.exitFullscreen().catch(() =>
                      setFullscreenError(true)
                    )}
                >
                  Exit fullscreen
                </Button>
              )}
              <div className="absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-between pointer-events-none">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Previous room"
                  className="pointer-events-auto bg-surface"
                  disabled={index === 0}
                  onClick={() => setIndex((value) => value - 1)}
                >
                  <ChevronLeft className="h-5 w-5" />
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label="Next room"
                  className="pointer-events-auto bg-surface"
                  disabled={index === scenes.length - 1}
                  onClick={() => setIndex((value) => value + 1)}
                >
                  <ChevronRight className="h-5 w-5" />
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p role="status" className="text-sm text-muted-foreground">
                {index + 1} / {scenes.length}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void expand()}
                >
                  <Maximize2 className="h-4 w-4" />Expand
                </Button>
                {!preview && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setStarted(false)}
                  >
                    Close walkthrough
                  </Button>
                )}
              </div>
            </div>
            {fullscreenError && (
              <p role="status" className="text-xs text-muted-foreground">
                Fullscreen unavailable on this device.
              </p>
            )}
            <div
              className="flex gap-2 overflow-x-auto pb-1"
              aria-label="Choose a room"
            >
              {scenes.map((item, roomIndex) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={index === roomIndex}
                  className={`min-h-11 shrink-0 rounded-lg border px-3 text-sm ${
                    index === roomIndex
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-surface-border"
                  }`}
                  onClick={() => setIndex(roomIndex)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </>
        )}
    </section>
  );
}
