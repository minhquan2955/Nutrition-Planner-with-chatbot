ALTER TABLE users ADD COLUMN birth_date DATE;

UPDATE users u
SET birth_date = p.birth_date
FROM nutrition_profiles p
WHERE p.user_id = u.id AND p.is_current;
