CREATE TABLE daily_checklists (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day DATE NOT NULL,
    items JSONB NOT NULL,
    complete BOOLEAN NOT NULL,
    PRIMARY KEY (user_id, day)
);
