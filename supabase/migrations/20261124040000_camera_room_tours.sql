BEGIN;

ALTER TABLE public.property_media ADD COLUMN tour_projection text
  CHECK (tour_projection IN ('photo','equirectangular'));
ALTER TABLE public.properties ADD COLUMN room_tour_media_ids uuid[] NOT NULL DEFAULT '{}';

CREATE FUNCTION private.validate_property_room_tour() RETURNS trigger
LANGUAGE plpgsql SET search_path='' AS $$
DECLARE v_count integer;
BEGIN
  IF cardinality(NEW.room_tour_media_ids)=0 THEN RETURN NEW; END IF;
  IF cardinality(NEW.room_tour_media_ids)>12 OR array_ndims(NEW.room_tour_media_ids)<>1
    OR array_position(NEW.room_tour_media_ids,NULL) IS NOT NULL
    OR (SELECT count(DISTINCT x) FROM unnest(NEW.room_tour_media_ids) x)<>cardinality(NEW.room_tour_media_ids)
  THEN RAISE EXCEPTION 'A room tour needs up to 12 distinct rooms' USING ERRCODE='23514'; END IF;
  SELECT count(*) INTO v_count FROM public.property_media m
  WHERE m.id=ANY(NEW.room_tour_media_ids) AND m.property_id=NEW.id
    AND m.organization_id=NEW.organization_id AND m.tour_projection IS NOT NULL;
  IF v_count<>cardinality(NEW.room_tour_media_ids) THEN
    RAISE EXCEPTION 'Tour rooms must belong to this property and organization' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER validate_property_room_tour BEFORE INSERT OR UPDATE OF room_tour_media_ids,organization_id
  ON public.properties FOR EACH ROW EXECUTE FUNCTION private.validate_property_room_tour();

-- Uploaded rooms stay private until the property selects them in a saved tour.
CREATE POLICY room_tour_draft_visibility ON public.property_media AS RESTRICTIVE FOR SELECT TO anon,authenticated
USING (tour_projection IS NULL OR EXISTS (
  SELECT 1 FROM public.organization_members m
  WHERE m.organization_id=property_media.organization_id AND m.user_id=auth.uid()
) OR EXISTS (
  SELECT 1 FROM public.properties p
  JOIN public.listings l ON l.property_id=p.id AND l.organization_id=p.organization_id
  JOIN public.organizations o ON o.id=p.organization_id
  WHERE p.id=property_media.property_id AND property_media.id=ANY(p.room_tour_media_ids)
    AND l.status='listed' AND l.visibility='public' AND o.verified AND NOT coalesce(o.suspended,false)
));

CREATE OR REPLACE FUNCTION private.property_media_is_publicly_listed(p_storage_path text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.property_media pm
    JOIN public.properties p ON p.id=pm.property_id
    JOIN public.listings l ON l.property_id=p.id
    JOIN public.organizations o ON o.id=l.organization_id
    WHERE pm.storage_path=p_storage_path AND l.status='listed' AND l.visibility='public'
      AND o.verified AND NOT coalesce(o.suspended,false)
      AND (pm.tour_projection IS NULL OR pm.id=ANY(p.room_tour_media_ids))
  );
$$;
REVOKE ALL ON FUNCTION private.property_media_is_publicly_listed(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.property_media_is_publicly_listed(text) TO anon,authenticated,service_role;

NOTIFY pgrst,'reload schema';
COMMIT;
