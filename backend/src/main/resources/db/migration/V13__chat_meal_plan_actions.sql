ALTER TABLE chat_messages
    ADD COLUMN meal_job_id UUID REFERENCES meal_plan_jobs(id) ON DELETE SET NULL,
    ADD COLUMN meal_action VARCHAR(20) CHECK (meal_action IN ('CREATED', 'ALREADY_ACTIVE')),
    ADD COLUMN meal_notice VARCHAR(32),
    ADD COLUMN retry_of UUID;
