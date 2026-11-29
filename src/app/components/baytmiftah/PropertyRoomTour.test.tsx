import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
vi.mock(
  "./RoomPanorama",
  () => ({
    default: ({ label }: { label: string }) => <div>Panorama {label}</div>,
  }),
);
import { PropertyRoomTour } from "./PropertyRoomTour";
const url =
  "https://test.supabase.co/storage/v1/object/sign/property-media/org/room.jpg?token=x";
const scenes = [{
  id: "one",
  label: "Living room",
  projection: "photo" as const,
  url,
}, {
  id: "two",
  label: "Kitchen",
  projection: "equirectangular" as const,
  url,
}];
it("loads room media on request and supports forward/back room navigation", async () => {
  render(<PropertyRoomTour scenes={scenes} />);
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Start walkthrough" }));
  expect(screen.getByRole("img", { name: "Living room" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Previous room" })).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Next room" }));
  expect(await screen.findByText("Panorama Kitchen")).toBeVisible();
  expect(screen.getByRole("button", { name: "Next room" })).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Living room", exact: true }),
  );
  expect(screen.getByRole("img", { name: "Living room" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Close walkthrough" }));
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});
it("does not render arbitrary external or unsaved blob images to clients", () => {
  const view = render(
    <PropertyRoomTour
      scenes={[{ ...scenes[0], url: "https://tracker.example/image.jpg" }]}
    />,
  );
  expect(view.container.firstChild).toBeNull();
  view.rerender(
    <PropertyRoomTour scenes={[{ ...scenes[0], url: "blob:local" }]} />,
  );
  expect(view.container.firstChild).toBeNull();
});
