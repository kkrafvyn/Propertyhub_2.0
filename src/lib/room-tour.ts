export type TourProjection = "photo" | "equirectangular";
export type RoomTourScene = {
  id: string;
  label: string;
  projection: TourProjection;
  url: string;
};
export type RoomTourDraft = RoomTourScene & { file?: File };
export const MAX_TOUR_ROOMS = 12;
export function getRoomTourScenes(property: any): RoomTourScene[] {
  const ids = Array.isArray(property?.room_tour_media_ids)
    ? property.room_tour_media_ids
    : [];
  const media = Array.isArray(property?.media)
    ? property.media
    : Array.isArray(property?.property_media)
    ? property.property_media
    : [];
  return [
    ...new Set<string>(ids.filter((id: unknown) => typeof id === "string")),
  ].slice(0, MAX_TOUR_ROOMS).flatMap((id) => {
    const row = media.find((item: any) => item.id === id);
    if (
      !row || !["photo", "equirectangular"].includes(row.tour_projection) ||
      !isRoomImageUrl(row.public_url)
    ) return [];
    return [{
      id,
      label: String(row.alt_text || "Room").slice(0, 60),
      projection: row.tour_projection,
      url: row.public_url,
    }];
  });
}
export function isRoomImageUrl(
  value: unknown,
  preview = false,
): value is string {
  if (typeof value !== "string") return false;
  if (preview && value.startsWith("blob:")) return true;
  try {
    const url = new URL(value),
      base = new URL(import.meta.env.VITE_SUPABASE_URL);
    return url.protocol === "https:" && url.origin === base.origin &&
      url.pathname.startsWith("/storage/v1/object/") && !url.username &&
      !url.password;
  } catch {
    return false;
  }
}
export function validateRoomTourDraft(scenes: RoomTourDraft[]) {
  if (
    scenes.length > MAX_TOUR_ROOMS ||
    new Set(scenes.map((scene) => scene.id)).size !== scenes.length
  ) throw new Error("Use up to 12 rooms.");
  for (const scene of scenes) {
    if (
      !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(
        scene.id,
      ) || !scene.label.trim() || scene.label.trim().length > 60 ||
      !["photo", "equirectangular"].includes(scene.projection)
    ) throw new Error("Give each room a name.");
  }
}
