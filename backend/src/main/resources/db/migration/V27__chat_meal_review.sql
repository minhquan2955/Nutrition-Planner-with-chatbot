ALTER TABLE chat_messages
    ADD COLUMN meal_review_date DATE,
    ADD COLUMN meal_review_saved_id UUID,
    ADD COLUMN meal_review_candidate_id UUID,
    ADD COLUMN meal_review_of UUID,
    ADD CONSTRAINT chat_meal_review_snapshot CHECK (
        (meal_review_date IS NULL AND meal_review_saved_id IS NULL AND meal_review_candidate_id IS NULL)
        OR (role = 'ASSISTANT' AND meal_review_date IS NOT NULL AND meal_review_saved_id IS NOT NULL
            AND meal_review_candidate_id IS NOT NULL AND meal_review_saved_id <> meal_review_candidate_id)
    );
