import { expect, it } from "vitest";
import {
  getRoomTourScenes,
  isRoomImageUrl,
  validateRoomTourDraft,
} from "./room-tour";
import { getPropertyMediaItems } from "./property-media";
const id = "40000000-0000-0000-0000-000000000001";
const url =
  "https://test.supabase.co/storage/v1/object/sign/property-media/org/p/room.jpg?token=test";
it("exposes only the saved rooms in saved order and rejects external image sources", () => {
  const data = {
    room_tour_media_ids: [id],
    media: [{
      id,
      alt_text: "Living room",
      public_url: url,
      tour_projection: "photo",
    }, {
      id: "staged",
      alt_text: "Private draft",
      public_url: url,
      tour_projection: "photo",
    }],
  };
  expect(getRoomTourScenes(data)).toEqual([{
    id,
    label: "Living room",
    url,
    projection: "photo",
  }]);
  data.media[0].public_url = "https://tracker.example/room.jpg";
  expect(getRoomTourScenes(data)).toEqual([]);
  expect(isRoomImageUrl("blob:preview")).toBe(false);
  expect(isRoomImageUrl("blob:preview", true)).toBe(true);
});
it("does not use staged camera captures as public cover photos", () => {
  const photo = { id, public_url: url, tour_projection: "photo" };
  expect(getPropertyMediaItems({ media: [photo] })).toEqual([]);
  expect(getPropertyMediaItems({ media: [photo], room_tour_media_ids: [id] }))
    .toEqual([photo]);
  const normal = { id: "cover", public_url: url };
  expect(
    getPropertyMediaItems({
      media: [photo, normal],
      room_tour_media_ids: [id],
    }),
  ).toEqual([normal]);
});
it("validates room labels and stable IDs before an upload can begin", () => {
  expect(() =>
    validateRoomTourDraft([{ id, label: "", projection: "photo", url }])
  ).toThrow();
  expect(() =>
    validateRoomTourDraft([{
      id: "invalid",
      label: "Room",
      projection: "photo",
      url,
    }])
  ).toThrow();
  expect(() =>
    validateRoomTourDraft([{ id, label: "Room", projection: "photo", url }])
  ).not.toThrow();
});
