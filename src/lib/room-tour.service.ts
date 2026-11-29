import { supabase } from "./supabase";
import { propertyMediaService } from "./property-media.service";
import {
  validateClientUpload,
  validateFileSignature,
} from "./security/upload-validation";
import { type RoomTourDraft, validateRoomTourDraft } from "./room-tour";
const bucket = import.meta.env.VITE_PROPERTY_MEDIA_BUCKET || "property-media";

export const roomTourService = {
  async save(
    { organizationId, propertyId, userId, scenes }: {
      organizationId: string;
      propertyId: string;
      userId: string;
      scenes: RoomTourDraft[];
    },
  ) {
    if (!organizationId || !propertyId || !userId) {
      throw new Error("Sign in to save this tour.");
    }
    validateRoomTourDraft(scenes);
    for (const scene of scenes) {
      if (scene.file) {
        validateClientUpload({ file: scene.file, maxBytes: 10 * 1024 * 1024 });
        await validateFileSignature(scene.file);
      }
    }
    const existing = await propertyMediaService.getPropertyMedia(propertyId);
    const existingById = new Map<
      string,
      { organization_id: string; tour_projection?: string | null }
    >(existing.map((row) => [row.id, row]));
    for (const scene of scenes) {
      const row = existingById.get(scene.id);
      if (
        row && (row.organization_id !== organizationId || !row.tour_projection)
      ) throw new Error("This room does not belong to the tour.");
      if (!row && !scene.file) {
        throw new Error("A room photo is missing. Add it again.");
      }
    }
    for (const scene of scenes) {
      const row = existingById.get(scene.id);
      if (row) {
        const { error } = await supabase.from("property_media").update({
          alt_text: scene.label.trim(),
          tour_projection: scene.projection,
          is_primary: false,
        }).eq("id", scene.id).eq("property_id", propertyId).eq(
          "organization_id",
          organizationId,
        );
        if (error) throw error;
        continue;
      }
      const path =
        `${organizationId}/${propertyId}/tour-${scene.id}-${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage.from(bucket).upload(
        path,
        scene.file!,
        { contentType: scene.file!.type, cacheControl: "3600", upsert: false },
      );
      if (uploadError) {
        const { data: committed } = await supabase.from("property_media")
          .select("id").eq("id", scene.id).eq("property_id", propertyId).eq(
            "organization_id",
            organizationId,
          ).maybeSingle();
        if (committed) continue;
        throw uploadError;
      }
      try {
        const { data: signed, error: signError } = await supabase.storage.from(
          bucket,
        ).createSignedUrl(path, 3600);
        if (signError || !signed?.signedUrl) {
          throw signError || new Error("Could not prepare the room photo.");
        }
        const { error } = await supabase.from("property_media").insert({
          id: scene.id,
          organization_id: organizationId,
          property_id: propertyId,
          created_by: userId,
          storage_path: path,
          public_url: signed.signedUrl,
          alt_text: scene.label.trim(),
          tour_projection: scene.projection,
          sort_order: 0,
          is_primary: false,
        });
        if (error) throw error;
      } catch (error) {
        const { data: committed, error: lookupError } = await supabase.from(
          "property_media",
        ).select("id").eq("id", scene.id).eq("property_id", propertyId).eq(
          "organization_id",
          organizationId,
        ).maybeSingle();
        if (committed) continue;
        if (!lookupError) await supabase.storage.from(bucket).remove([path]);
        throw error;
      }
    }
    const { data, error } = await supabase.from("properties").update({
      room_tour_media_ids: scenes.map((scene) => scene.id),
    }).eq("id", propertyId).eq("organization_id", organizationId).select("id")
      .single();
    if (error || !data) {
      throw error || new Error("The room tour could not be saved.");
    }
  },
};
