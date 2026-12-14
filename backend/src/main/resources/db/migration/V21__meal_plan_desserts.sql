ALTER TABLE recipes ADD COLUMN is_dessert BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE recipes SET is_dessert = TRUE WHERE id = '40000000-0000-0000-0000-000000000013';

-- Reuse the existing Vietnamese food composition entry for a 100 g serving of orange.
INSERT INTO ingredients (id, source_id, ingredient_key, version, name, category, preparation_state, allergen_flags, status)
SELECT '31000000-0000-0000-0000-000000005002', '20000000-0000-0000-0000-000000000003',
       '31000000-0000-0000-0000-000000005002', 1, name, 'Trái cây', preparation_state, '[]', 'ACTIVE'
FROM food_lookup WHERE id = 'vn-5002';

INSERT INTO nutrient_values (ingredient_id, kcal, protein_g, carbohydrate_g, fat_g, source_locator)
SELECT '31000000-0000-0000-0000-000000005002', kcal, protein_g, carbohydrate_g, fat_g, source_locator
FROM food_lookup WHERE id = 'vn-5002';

INSERT INTO recipes (id, recipe_key, version, name, instructions, standard_servings, source_id, source_locator, status, is_dessert)
SELECT '40000000-0000-0000-0000-000000000014', '40000000-0000-0000-0000-000000000014', 1,
       name, 'Cân 100 g cam đã bỏ vỏ, lấy phần ăn được.', 1, '20000000-0000-0000-0000-000000000003',
       source_locator, 'ACTIVE', TRUE
FROM food_lookup WHERE id = 'vn-5002';

INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity_g)
VALUES ('40000000-0000-0000-0000-000000000014', '31000000-0000-0000-0000-000000005002', 100);
