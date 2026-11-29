import {
  validateClientUpload,
  validateFileSignature,
} from "./security/upload-validation";
import type { TourProjection } from "./room-tour";

export async function prepareRoomTourImage(
  file: File,
  projection: TourProjection,
): Promise<File> {
  validateClientUpload({ file, maxBytes: 10 * 1024 * 1024 });
  await validateFileSignature(file);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Choose a readable photo."));
      image.src = url;
    });
    const width = image.naturalWidth, height = image.naturalHeight;
    if (!width || !height || width * height > 100_000_000) {
      throw new Error("This image is too large.");
    }
    if (
      projection === "equirectangular" &&
      (Math.abs(width / height - 2) > 0.05 || width < 1024)
    ) throw new Error("Use a full 360° photo in 2:1 format.");
    const scale = Math.min(
      1,
      (projection === "equirectangular" ? 4096 : 2048) /
        Math.max(width, height),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Photo processing is unavailable.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new Error("Photo processing failed.")),
        "image/jpeg",
        0.88,
      )
    );
    return new File([blob], "room.jpg", { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
