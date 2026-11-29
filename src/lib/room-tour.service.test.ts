import { beforeEach, expect, it, vi } from "vitest";
const mock = vi.hoisted(() => ({
  media: vi.fn(),
  upload: vi.fn(),
  sign: vi.fn(),
  remove: vi.fn(),
  operations: [] as any[],
  lookup: null as any,
}));
vi.mock(
  "./property-media.service",
  () => ({ propertyMediaService: { getPropertyMedia: mock.media } }),
);
vi.mock(
  "./security/upload-validation",
  () => ({ validateClientUpload: vi.fn(), validateFileSignature: vi.fn() }),
);
vi.mock(
  "./supabase",
  () => ({
    supabase: {
      storage: {
        from: () => ({
          upload: mock.upload,
          createSignedUrl: mock.sign,
          remove: mock.remove,
        }),
      },
      from: (table: string) => {
        const q: any = {};
        for (const method of ["update", "insert"]) {
          q[method] = (payload: unknown) => {
            mock.operations.push([table, method, payload]);
            return q;
          };
        }
        for (const method of ["eq", "select"]) q[method] = () => q;
        q.single = async () => ({ data: { id: "property" }, error: null });
        q.maybeSingle = async () => ({ data: mock.lookup, error: null });
        q.then = (resolve: any) =>
          Promise.resolve({ data: null, error: null }).then(resolve);
        return q;
      },
    },
  }),
);
import { roomTourService } from "./room-tour.service";
const id = "40000000-0000-0000-0000-000000000001",
  id2 = "40000000-0000-0000-0000-000000000002";
const room = {
  id,
  label: "Kitchen",
  projection: "photo" as const,
  url: "",
  file: new File(["photo"], "room.jpg", { type: "image/jpeg" }),
};
const params = {
  organizationId: "org",
  propertyId: "property",
  userId: "user",
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.operations = [];
  mock.lookup = null;
  mock.media.mockResolvedValue([]);
  mock.upload.mockResolvedValue({ error: null });
  mock.sign.mockResolvedValue({
    data: {
      signedUrl:
        "https://test.supabase.co/storage/v1/object/sign/property-media/room.jpg?token=x",
    },
    error: null,
  });
  mock.remove.mockResolvedValue({ error: null });
});
it("selects the saved room IDs only after all uploads succeed", async () => {
  await roomTourService.save({ ...params, scenes: [room] });
  expect(mock.upload).toHaveBeenCalledWith(
    expect.stringContaining(id),
    room.file,
    expect.objectContaining({ upsert: false }),
  );
  expect(mock.operations.map((item) => item[0])).toEqual([
    "property_media",
    "properties",
  ]);
  expect(mock.operations.at(-1)[2]).toEqual({ room_tour_media_ids: [id] });
});
it("retains the previous published tour when a later room cannot upload", async () => {
  mock.upload.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({
    error: new Error("offline"),
  });
  await expect(
    roomTourService.save({ ...params, scenes: [room, { ...room, id: id2 }] }),
  ).rejects.toThrow("offline");
  expect(mock.operations.filter((item) => item[0] === "properties"))
    .toHaveLength(0);
});
it("reuses staged rooms when retrying rather than uploading duplicates", async () => {
  mock.media.mockResolvedValue([{
    id,
    organization_id: "org",
    tour_projection: "photo",
  }]);
  await roomTourService.save({ ...params, scenes: [room] });
  expect(mock.upload).not.toHaveBeenCalled();
  expect(mock.operations.at(-1)[2]).toEqual({ room_tour_media_ids: [id] });
});
it("rejects missing photos and rows from another organization before uploading", async () => {
  await expect(
    roomTourService.save({ ...params, scenes: [{ ...room, file: undefined }] }),
  ).rejects.toThrow("missing");
  mock.media.mockResolvedValue([{
    id,
    organization_id: "other",
    tour_projection: "photo",
  }]);
  await expect(roomTourService.save({ ...params, scenes: [room] })).rejects
    .toThrow("does not belong");
  expect(mock.upload).not.toHaveBeenCalled();
});
it("unpublishes a removed tour without deleting the owner's images", async () => {
  await roomTourService.save({ ...params, scenes: [] });
  expect(mock.operations).toEqual([["properties", "update", {
    room_tour_media_ids: [],
  }]]);
  expect(mock.remove).not.toHaveBeenCalled();
});
