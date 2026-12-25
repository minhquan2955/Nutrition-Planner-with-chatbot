ALTER TABLE nutrition_profiles
    ADD COLUMN target_weight_kg NUMERIC(6,3)
    CHECK (target_weight_kg IS NULL OR (target_weight_kg > 0 AND target_weight_kg <= 500));

UPDATE nutrition_profiles
SET target_weight_kg = weight_kg
WHERE goal = 'MAINTAIN' AND target_weight_kg IS NULL;
