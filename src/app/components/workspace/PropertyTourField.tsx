import { useId, useState } from "react";
import { Box, ChevronDown, ChevronUp } from "lucide-react";
import { normalizeMatterportTourUrl } from "../../../lib/virtual-tour";
import { Input } from "../ui/Input";
import { Button } from "../ui/Button";
import { Property3DTour } from "../baytmiftah/Property3DTour";
import { RoomTourEditor } from "./RoomTourEditor";
import type { RoomTourDraft } from "../../../lib/room-tour";

export function PropertyTourField(
  {
    value,
    onChange,
    propertyName,
    disabled = false,
    rooms = [],
    onRoomsChange,
    onBusyChange,
  }: {
    value: string;
    onChange: (value: string) => void;
    propertyName: string;
    disabled?: boolean;
    rooms?: RoomTourDraft[];
    onRoomsChange?: (rooms: RoomTourDraft[]) => void;
    onBusyChange?: (busy: boolean) => void;
  },
) {
  const [preview, setPreview] = useState(false);
  const [mode, setMode] = useState<"camera" | "scan">(() =>
    onRoomsChange && (rooms.length > 0 || !value) ? "camera" : "scan"
  );
  const previewId = useId();
  const safeUrl = normalizeMatterportTourUrl(value);
  return (
    <div className="space-y-3 rounded-2xl border border-surface-border bg-surface-subtle/60 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Box className="h-4 w-4 text-primary" aria-hidden="true" />Virtual tour
        {" "}
        <span className="text-xs font-normal text-muted-foreground">
          Optional
        </span>
      </div>
      {onRoomsChange && (
        <div className="flex gap-2" role="group" aria-label="Tour source">
          <Button
            type="button"
            size="sm"
            variant={mode === "camera" ? "default" : "outline"}
            aria-pressed={mode === "camera"}
            onClick={() =>
              setMode("camera")}
          >
            Camera / 360°
          </Button>
          <Button
            type="button"
            size="sm"
            variant={mode === "scan" ? "default" : "outline"}
            aria-pressed={mode === "scan"}
            onClick={() =>
              setMode("scan")}
          >
            3D scan
          </Button>
        </div>
      )}
      {mode === "camera" && onRoomsChange
        ? (
          <RoomTourEditor
            scenes={rooms}
            onChange={onRoomsChange}
            disabled={disabled}
            onBusyChange={onBusyChange}
          />
        )
        : (
          <>
            <Input
              label="Matterport tour link"
              type="url"
              maxLength={2048}
              autoComplete="off"
              value={value}
              disabled={disabled}
              onChange={(event) => onChange(event.target.value)}
              placeholder="https://my.matterport.com/show/?m=…"
              description="Public or unlisted scan link."
              error={value.trim() && !safeUrl
                ? "Enter a valid Matterport link."
                : undefined}
            />
            {safeUrl && (
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  aria-expanded={preview}
                  onClick={() => setPreview((current) => !current)}
                >
                  {preview
                    ? <ChevronUp className="h-4 w-4" />
                    : <ChevronDown className="h-4 w-4" />}
                  {preview ? "Hide tour preview" : "Preview tour"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => {
                    onChange("");
                    setPreview(false);
                  }}
                >
                  Remove tour link
                </Button>
              </div>
            )}
            {preview && safeUrl && (
              <Property3DTour
                tourUrl={safeUrl}
                propertyName={propertyName}
                sectionId={previewId}
              />
            )}
          </>
        )}
    </div>
  );
}
