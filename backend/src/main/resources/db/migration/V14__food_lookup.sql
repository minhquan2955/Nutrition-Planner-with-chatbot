-- Nutrient values are per 100 g of the edible portion for the recorded preparation state.
CREATE TABLE food_lookup (
    id TEXT PRIMARY KEY CHECK (btrim(id) <> ''),
    name TEXT NOT NULL CHECK (btrim(name) <> ''),
    preparation_state TEXT CHECK (btrim(preparation_state) <> ''),
    kcal NUMERIC(12,3) CHECK (kcal >= 0),
    protein_g NUMERIC(12,3) CHECK (protein_g >= 0),
    fat_g NUMERIC(12,3) CHECK (fat_g >= 0),
    carbohydrate_g NUMERIC(12,3) CHECK (carbohydrate_g >= 0),
    source_title TEXT NOT NULL CHECK (btrim(source_title) <> ''),
    source_locator TEXT NOT NULL CHECK (btrim(source_locator) <> '')
);
