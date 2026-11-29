import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({ prepare: vi.fn() }));
vi.mock(
  "../../../lib/room-tour-image",
  () => ({ prepareRoomTourImage: mock.prepare }),
);
vi.mock(
  "@capacitor/core",
  () => ({ Capacitor: { isNativePlatform: () => false } }),
);
vi.mock("./RoomTourCamera", () => ({
  RoomTourCamera: ({ open, onCapture, onClose }: any) =>
    open
      ? (
        <button
          onClick={() => {
            onCapture(new File(["photo"], "room.jpg", { type: "image/jpeg" }));
            onClose();
          }}
        >
          Take test photo
        </button>
      )
      : null,
}));
import { PropertyTourField } from "./PropertyTourField";
import type { RoomTourDraft } from "../../../lib/room-tour";
function Editor() {
  const [rooms, setRooms] = useState<RoomTourDraft[]>([]);
  return (
    <PropertyTourField
      value=""
      onChange={() => {}}
      propertyName="Home"
      rooms={rooms}
      onRoomsChange={setRooms}
    />
  );
}
beforeEach(() => {
  mock.prepare.mockReset().mockImplementation(async (file) => file);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:room");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());
it("lets an owner capture, name, reorder and remove rooms", async () => {
  render(<Editor />);
  fireEvent.click(screen.getByRole("button", { name: "Camera", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Take test photo" }));
  fireEvent.change(
    await screen.findByRole("textbox", { name: "Room 1 name" }),
    { target: { value: "Kitchen" } },
  );
  fireEvent.click(screen.getByRole("button", { name: "Camera", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Take test photo" }));
  await screen.findByRole("textbox", { name: "Room 2 name" });
  fireEvent.click(screen.getByRole("button", { name: "Move Room 2 up" }));
  expect(screen.getByRole("textbox", { name: "Room 1 name" })).toHaveValue(
    "Room 2",
  );
  fireEvent.click(screen.getByRole("button", { name: "Remove Kitchen" }));
  expect(screen.queryByRole("textbox", { name: "Room 2 name" })).not
    .toBeInTheDocument();
});
it("preserves captured files when switching tour sources and releases preview URLs", async () => {
  const view = render(<Editor />);
  fireEvent.click(screen.getByRole("button", { name: "Camera", exact: true }));
  fireEvent.click(screen.getByRole("button", { name: "Take test photo" }));
  await screen.findByRole("textbox", { name: "Room 1 name" });
  fireEvent.click(screen.getByRole("button", { name: "3D scan", exact: true }));
  fireEvent.click(
    screen.getByRole("button", { name: "Camera / 360°", exact: true }),
  );
  expect(screen.getByRole("textbox", { name: "Room 1 name" })).toHaveValue(
    "Room 1",
  );
  view.unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:room");
});
it("keeps the existing room list when an invalid 360° photo is rejected", async () => {
  mock.prepare.mockRejectedValueOnce(
    new Error("Use a full 360° photo in 2:1 format."),
  );
  const view = render(<Editor />);
  const input = view.container.querySelector(
    'input[aria-label="360 degree room photo"]',
  )!;
  fireEvent.change(input, {
    target: { files: [new File(["bad"], "room.jpg", { type: "image/jpeg" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("2:1 format");
  expect(screen.queryByRole("textbox", { name: "Room 1 name" })).not
    .toBeInTheDocument();
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Camera", exact: true }))
      .toBeEnabled()
  );
});
