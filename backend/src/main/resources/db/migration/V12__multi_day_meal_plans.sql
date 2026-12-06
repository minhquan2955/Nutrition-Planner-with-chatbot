ALTER TABLE meal_plan_jobs ADD COLUMN day_count SMALLINT NOT NULL DEFAULT 1 CHECK (day_count IN (1, 7));
ALTER TABLE meal_plan_days DROP CONSTRAINT meal_plan_days_meal_plan_id_key,
    ADD UNIQUE (meal_plan_id, date);
