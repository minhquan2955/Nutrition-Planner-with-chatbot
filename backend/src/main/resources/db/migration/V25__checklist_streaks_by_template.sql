ALTER TABLE checklist_preferences ADD COLUMN template_revisions JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Existing progress was recorded only for the active revision. Keep that revision
-- and allocate fresh ones to the remaining saved templates.
WITH versions AS (
    SELECT preferences.user_id,
           jsonb_object_agg(template.value->>'id',
               CASE WHEN template.value->>'id' = preferences.active_id::text THEN preferences.revision
                    ELSE preferences.revision + template.ordinality END) AS revisions,
           preferences.revision + jsonb_array_length(preferences.templates) AS latest
    FROM checklist_preferences preferences
    CROSS JOIN LATERAL jsonb_array_elements(preferences.templates) WITH ORDINALITY AS template(value, ordinality)
    GROUP BY preferences.user_id
)
UPDATE checklist_preferences preferences
SET template_revisions = versions.revisions, revision = versions.latest
FROM versions
WHERE preferences.user_id = versions.user_id;

ALTER TABLE daily_checklists DROP CONSTRAINT daily_checklists_pkey,
    ADD PRIMARY KEY (user_id, revision, day);
