import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock(
  "./security/upload-validation",
  () => ({ validateClientUpload: vi.fn(), validateFileSignature: vi.fn() }),
);
import { prepareRoomTourImage } from "./room-tour-image";
let dimensions = { width: 2400, height: 1600 };
const draw = vi.fn();
beforeEach(() => {
  dimensions = { width: 2400, height: 1600 };
  draw.mockReset();
  vi.stubGlobal(
    "Image",
    class {
      naturalWidth = dimensions.width;
      naturalHeight = dimensions.height;
      onload?: () => void;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:original");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    { drawImage: draw } as any,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    (callback) =>
      callback(new Blob(["encoded pixels"], { type: "image/jpeg" })),
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
it("re-encodes captures as resized JPEGs instead of forwarding original image metadata", async () => {
  const original = new File(["original metadata"], "camera.png", {
    type: "image/png",
  });
  const result = await prepareRoomTourImage(original, "photo");
  expect(result).not.toBe(original);
  expect(result.type).toBe("image/jpeg");
  expect(result.name).toBe("room.jpg");
  expect(draw.mock.calls[0][3]).toBe(2048);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:original");
});
it("rejects an ordinary photo labelled as a full 360° sphere", async () => {
  await expect(
    prepareRoomTourImage(
      new File(["photo"], "room.jpg", { type: "image/jpeg" }),
      "equirectangular",
    ),
  ).rejects.toThrow("2:1 format");
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:original");
});
it("limits a 360° image to a mobile-friendly 4096 pixels wide", async () => {
  dimensions = { width: 8000, height: 4000 };
  await prepareRoomTourImage(
    new File(["photo"], "room.jpg", { type: "image/jpeg" }),
    "equirectangular",
  );
  expect(draw.mock.calls[0].slice(3)).toEqual([4096, 2048]);
});
