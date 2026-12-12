ALTER TABLE meal_plans
    ALTER COLUMN generation_job_id DROP NOT NULL,
    ADD COLUMN manual_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    ADD CONSTRAINT meal_plans_one_origin CHECK ((generation_job_id IS NULL) <> (manual_user_id IS NULL));

CREATE INDEX latest_manual_meal_plan ON meal_plans (manual_user_id, created_at DESC, id DESC)
    WHERE manual_user_id IS NOT NULL;

ALTER TABLE meal_plan_days ALTER COLUMN target_kcal DROP NOT NULL;
