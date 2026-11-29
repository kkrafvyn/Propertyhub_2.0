import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RoomTourCamera } from "./RoomTourCamera";
const stop = vi.fn(), getUserMedia = vi.fn();
function cameraStream() {
  const stream = new MediaStream();
  stream.getTracks = vi.fn(() => [{ stop } as unknown as MediaStreamTrack]);
  return stream;
}
beforeEach(() => {
  vi.clearAllMocks();
  getUserMedia.mockReset();
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia },
  });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
  getUserMedia.mockResolvedValue(cameraStream());
});
afterEach(() => vi.restoreAllMocks());
it("requests only video after opening and stops the camera when the dialog closes", async () => {
  const close = vi.fn();
  const view = render(
    <RoomTourCamera open={false} onClose={close} onCapture={vi.fn()} />,
  );
  expect(getUserMedia).not.toHaveBeenCalled();
  view.rerender(<RoomTourCamera open onClose={close} onCapture={vi.fn()} />);
  await waitFor(() =>
    expect(getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false }),
    )
  );
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(stop).toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});
it("stops a permission response that arrives after the camera dialog has closed", async () => {
  let finish!: (value: any) => void;
  getUserMedia.mockImplementationOnce(() =>
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const view = render(
    <RoomTourCamera open onClose={vi.fn()} onCapture={vi.fn()} />,
  );
  view.rerender(
    <RoomTourCamera open={false} onClose={vi.fn()} onCapture={vi.fn()} />,
  );
  await act(async () => finish(cameraStream()));
  expect(stop).toHaveBeenCalled();
});
it("shows a useful fallback when camera permission is denied", async () => {
  getUserMedia.mockRejectedValueOnce(new Error("NotAllowedError"));
  render(<RoomTourCamera open onClose={vi.fn()} onCapture={vi.fn()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Camera unavailable",
  );
  expect(screen.getByRole("button", { name: "Take photo" })).toBeDisabled();
});
it("captures a frame as a photo and releases the camera", async () => {
  const captured = vi.fn(), close = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    { drawImage: vi.fn() } as any,
  );
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(
    (callback) => callback(new Blob(["jpeg pixels"], { type: "image/jpeg" })),
  );
  const view = render(
    <RoomTourCamera open onClose={close} onCapture={captured} />,
  );
  await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
  const video = view.container.ownerDocument.querySelector("video")!;
  Object.defineProperty(video, "videoWidth", { value: 1280 });
  Object.defineProperty(video, "videoHeight", { value: 720 });
  fireEvent.loadedMetadata(video);
  fireEvent.click(screen.getByRole("button", { name: "Take photo" }));
  await waitFor(() => expect(captured).toHaveBeenCalled());
  expect(captured.mock.calls[0][0]).toMatchObject({
    name: "room.jpg",
    type: "image/jpeg",
  });
  expect(stop).toHaveBeenCalled();
  expect(close).toHaveBeenCalled();
});
