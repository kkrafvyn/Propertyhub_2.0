import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { Button } from "../ui/Button";

export function RoomTourCamera(
  { open, onClose, onCapture }: {
    open: boolean;
    onClose: () => void;
    onCapture: (file: File) => void;
  },
) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const stop = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };
  useEffect(() => {
    if (!open) return;
    let active = true;
    setError("");
    setReady(false);
    void (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("Camera unavailable. Use Add photos instead.");
        }
        const next = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
        if (!active) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = next;
        if (video.current) {
          video.current.srcObject = next;
          await video.current.play();
        }
      } catch {
        stop();
        if (active) {
          setError("Camera unavailable. Allow camera access or add a photo.");
        }
      }
    })();
    const hide = () => {
      if (document.hidden) {
        stop();
        setReady(false);
        setError("Camera paused. Close and reopen to continue.");
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      active = false;
      stop();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [open]);
  const capture = async () => {
    const element = video.current;
    if (!element?.videoWidth || capturing) return;
    setCapturing(true);
    try {
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 2048 / element.videoWidth);
      canvas.width = Math.round(element.videoWidth * scale);
      canvas.height = Math.round(element.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) throw new Error();
      context.drawImage(element, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (result) => result ? resolve(result) : reject(),
          "image/jpeg",
          0.88,
        )
      );
      stop();
      onCapture(new File([blob], "room.jpg", { type: "image/jpeg" }));
      onClose();
    } catch {
      setError("Could not capture. Try again.");
    } finally {
      setCapturing(false);
    }
  };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          stop();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-2xl" aria-describedby={undefined}>
        <DialogHeader>
          <DialogTitle>Capture room</DialogTitle>
        </DialogHeader>
        <video
          ref={video}
          autoPlay
          muted
          playsInline
          onLoadedMetadata={() => setReady(true)}
          aria-label="Room camera preview"
          className="aspect-[4/3] w-full rounded-xl bg-black object-cover"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">{error}</p>
        )}
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              stop();
              onClose();
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={!ready || capturing || Boolean(error)}
            onClick={() => void capture()}
          >
            <Camera className="h-4 w-4" />Take photo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
