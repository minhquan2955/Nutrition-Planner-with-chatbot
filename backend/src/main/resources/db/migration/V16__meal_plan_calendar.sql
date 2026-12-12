CREATE TABLE meal_plan_calendar (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,
    saved_day_id UUID NOT NULL REFERENCES meal_plan_days(id) ON DELETE CASCADE,
    candidate_day_id UUID REFERENCES meal_plan_days(id) ON DELETE SET NULL,
    PRIMARY KEY (user_id, date),
    CHECK (saved_day_id <> candidate_day_id)
);

INSERT INTO meal_plan_calendar (user_id, date, saved_day_id)
SELECT DISTINCT ON (j.user_id, d.date) j.user_id, d.date, d.id
FROM meal_plan_days d
JOIN meal_plans p ON p.id = d.meal_plan_id
JOIN meal_plan_jobs j ON j.id = p.generation_job_id
WHERE j.status = 'SUCCEEDED'
ORDER BY j.user_id, d.date, p.created_at DESC, p.id DESC;
