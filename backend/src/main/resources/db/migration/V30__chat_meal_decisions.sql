ALTER TABLE meal_plan_jobs
    ADD COLUMN chat_decision VARCHAR(8) CHECK (chat_decision IN ('PENDING', 'ACCEPTED', 'REJECTED'));
