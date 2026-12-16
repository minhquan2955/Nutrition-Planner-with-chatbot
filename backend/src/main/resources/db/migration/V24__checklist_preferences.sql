CREATE TABLE checklist_preferences (
    user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    version INTEGER NOT NULL CHECK (version > 0),
    revision INTEGER NOT NULL CHECK (revision >= 0),
    templates JSONB NOT NULL,
    active_id UUID,
    reminder_time TIME
);

ALTER TABLE daily_checklists ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;
