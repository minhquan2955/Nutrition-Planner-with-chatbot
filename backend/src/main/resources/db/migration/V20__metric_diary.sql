CREATE TABLE metric_diary (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    metric VARCHAR(16) NOT NULL,
    day DATE NOT NULL,
    amount NUMERIC(10,2) NOT NULL CHECK (amount >= 0),
    PRIMARY KEY (user_id, metric, day)
);
ALTER TABLE users ADD COLUMN tracked_metric VARCHAR(16) NOT NULL DEFAULT 'WEIGHT';
