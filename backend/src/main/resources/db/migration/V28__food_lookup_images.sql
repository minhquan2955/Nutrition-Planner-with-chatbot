ALTER TABLE food_lookup ADD COLUMN image_url TEXT;

UPDATE food_lookup
SET image_url = '/foods/items/' || id || '.png'
WHERE image_url IS NULL;
