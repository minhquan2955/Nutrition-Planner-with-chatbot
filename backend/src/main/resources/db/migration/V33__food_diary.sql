CREATE TABLE food_diary_entries (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entry_date DATE NOT NULL,
    meal_slot VARCHAR(32) NOT NULL CHECK (meal_slot IN ('BREAKFAST', 'LUNCH', 'DINNER', 'SNACK')),
    source_type VARCHAR(32) NOT NULL CHECK (source_type IN ('FOOD_LOOKUP', 'MEAL_PLAN')),
    food_lookup_id TEXT REFERENCES food_lookup(id) ON DELETE SET NULL,
    recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL,
    item_name VARCHAR(255) NOT NULL CHECK (btrim(item_name) <> ''),
    image_url TEXT,
    unit VARCHAR(16) NOT NULL CHECK (unit IN ('GRAM', 'SERVING')),
    quantity_value NUMERIC(12,3) NOT NULL CHECK (quantity_value > 0 AND quantity_value <= 5000),
    kcal NUMERIC(12,2) NOT NULL CHECK (kcal >= 0),
    protein_g NUMERIC(12,2) NOT NULL CHECK (protein_g >= 0),
    carbohydrate_g NUMERIC(12,2) NOT NULL CHECK (carbohydrate_g >= 0),
    fat_g NUMERIC(12,2) NOT NULL CHECK (fat_g >= 0),
    note VARCHAR(280),
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX idx_food_diary_user_date
    ON food_diary_entries (user_id, entry_date, created_at, id);
