-- Keep public organization logos limited to inert raster image formats.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'organization-assets';
