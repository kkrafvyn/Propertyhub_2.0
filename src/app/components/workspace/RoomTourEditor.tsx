import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Camera,
  ImagePlus,
  Loader2,
  Trash2,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import { Button } from "../ui/Button";
import { Input } from "../ui/Input";
import {
  MAX_TOUR_ROOMS,
  type RoomTourDraft,
  type TourProjection,
} from "../../../lib/room-tour";
import { prepareRoomTourImage } from "../../../lib/room-tour-image";
import { RoomTourCamera } from "./RoomTourCamera";
import { PropertyRoomTour } from "../baytmiftah/PropertyRoomTour";

export function RoomTourEditor({
  scenes,
  onChange,
  disabled = false,
  onBusyChange,
}: {
  scenes: RoomTourDraft[];
  onChange: (scenes: RoomTourDraft[]) => void;
  disabled?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [cameraOpen, setCameraOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(false);
  const photoInput = useRef<HTMLInputElement>(null),
    panoInput = useRef<HTMLInputElement>(null);
  const active = useRef(true),
    draft = useRef(scenes),
    processing = useRef(false),
    busyCallback = useRef(onBusyChange);
  busyCallback.current = onBusyChange;
  draft.current = scenes;
  const displayed = useMemo(
    () =>
      scenes.map((scene) =>
        scene.file ? { ...scene, url: URL.createObjectURL(scene.file) } : scene
      ),
    [scenes],
  );
  useEffect(() => () => {
    displayed.forEach((scene) => {
      if (scene.file) URL.revokeObjectURL(scene.url);
    });
  }, [displayed]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      busyCallback.current?.(false);
    };
  }, []);
  useEffect(() => {
    busyCallback.current?.(busy || cameraOpen);
  }, [busy, cameraOpen]);
  const add = async (files: File[], projection: TourProjection) => {
    if (disabled || processing.current || !active.current) return;
    if (files.length + draft.current.length > MAX_TOUR_ROOMS) {
      setError("Use up to 12 rooms.");
      return;
    }
    processing.current = true;
    setBusy(true);
    setError("");
    try {
      const added: RoomTourDraft[] = [];
      for (const file of files) {
        const prepared = await prepareRoomTourImage(file, projection);
        if (!active.current) return;
        added.push({
          id: crypto.randomUUID(),
          label: `Room ${draft.current.length + added.length + 1}`,
          projection,
          url: "",
          file: prepared,
        });
      }
      if (active.current) onChange([...draft.current, ...added]);
    } catch (reason) {
      if (active.current) {
        setError(
          reason instanceof Error ? reason.message : "Could not add the photo.",
        );
      }
    } finally {
      processing.current = false;
      if (active.current) setBusy(false);
    }
  };
  const openCamera = async () => {
    setError("");
    if (!Capacitor.isNativePlatform()) {
      setCameraOpen(true);
      return;
    }
    if (processing.current) return;
    processing.current = true;
    setBusy(true);
    try {
      const { nativePluginsService } = await import(
        "../../../lib/native-plugins.service"
      );
      const photo = await nativePluginsService.capturePhoto("camera", 85);
      if (!active.current) return;
      const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/=]+)$/.exec(
        photo.base64Data,
      );
      if (!match) throw new Error("Could not read the photo.");
      const bytes = Uint8Array.from(
        atob(match[2]),
        (char) => char.charCodeAt(0),
      );
      processing.current = false;
      await add([
        new File([bytes], `room.${match[1] === "png" ? "png" : "jpg"}`, {
          type: `image/${match[1]}`,
        }),
      ], "photo");
    } catch (reason) {
      if (!/cancel/i.test(String(reason)) && active.current) {
        setError("Could not open the camera. Try Add photos.");
      }
    } finally {
      processing.current = false;
      if (active.current) setBusy(false);
    }
  };
  const move = (index: number, direction: number) => {
    const next = [...scenes];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    onChange(next);
  };
  const locked = disabled || busy;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={locked || scenes.length >= MAX_TOUR_ROOMS}
          onClick={() => void openCamera()}
        >
          <Camera className="h-4 w-4" />Camera
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={locked || scenes.length >= MAX_TOUR_ROOMS}
          onClick={() => photoInput.current?.click()}
        >
          <ImagePlus className="h-4 w-4" />Add photos
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={locked || scenes.length >= MAX_TOUR_ROOMS}
          onClick={() => panoInput.current?.click()}
        >
          Add 360° photo
        </Button>
      </div>
      <input
        ref={photoInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        aria-label="Room photos"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          event.target.value = "";
          void add(files, "photo");
        }}
      />
      <input
        ref={panoInput}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        aria-label="360 degree room photo"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          event.target.value = "";
          void add(files, "equirectangular");
        }}
      />
      {busy && (
        <p
          role="status"
          className="flex items-center gap-2 text-xs text-muted-foreground"
        >
          <Loader2 className="h-4 w-4 animate-spin" />Preparing photo…
        </p>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}
      </p>}
      {scenes.length === 0
        ? (
          <p className="text-xs text-muted-foreground">
            Capture each room. For 360°, add a 2:1 panoramic photo.
          </p>
        )
        : (
          <ol className="space-y-2">
            {displayed.map((scene, index) => (
              <li
                key={scene.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-surface-border bg-surface p-3"
              >
                <img
                  src={scene.url}
                  alt=""
                  className="h-16 w-20 rounded-lg object-cover"
                />
                <div className="min-w-32 flex-1">
                  <Input
                    label={`Room ${index + 1} name`}
                    maxLength={60}
                    value={scene.label}
                    disabled={locked}
                    onChange={(event) =>
                      onChange(scenes.map((item) =>
                        item.id === scene.id
                          ? { ...item, label: event.target.value }
                          : item
                      ))}
                  />
                  <span className="text-xs text-muted-foreground">
                    {scene.projection === "equirectangular" ? "360°" : "Photo"}
                  </span>
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${scene.label} up`}
                    disabled={locked || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Move ${scene.label} down`}
                    disabled={locked || index === scenes.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Remove ${scene.label}`}
                    disabled={locked}
                    onClick={() =>
                      onChange(scenes.filter((item) => item.id !== scene.id))}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ol>
        )}
      {scenes.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-expanded={preview}
          onClick={() => setPreview((value) => !value)}
        >
          {preview ? "Hide preview" : "Preview walkthrough"}
        </Button>
      )}
      {preview && scenes.length > 0 && (
        <PropertyRoomTour
          key={scenes.map((scene) => scene.id).join(",")}
          scenes={displayed}
          preview
        />
      )}
      <RoomTourCamera
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(file) => void add([file], "photo")}
      />
    </div>
  );
}
