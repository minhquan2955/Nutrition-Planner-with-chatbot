UPDATE recipes
SET name = 'Bánh chưng'
WHERE id = '40000000-0000-0000-0000-000000000006'::uuid
  AND name = 'Bánh chưng mẫu';

UPDATE meal_plan_items
SET recipe_name_snapshot = 'Bánh chưng'
WHERE recipe_id = '40000000-0000-0000-0000-000000000006'::uuid
  AND recipe_name_snapshot = 'Bánh chưng mẫu';
