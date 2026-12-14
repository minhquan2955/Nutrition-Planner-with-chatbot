INSERT INTO data_sources (id, title, publisher, reference, accessed_at) VALUES
('20000000-0000-0000-0000-000000000005', 'USDA FoodData Central · FNDDS 2021–2023',
 'USDA Agricultural Research Service', 'https://fdc.nal.usda.gov/download-datasets/', '2026-12-14T00:00:00Z'),
('20000000-0000-0000-0000-000000000006', 'Bảng thành phần thực phẩm Nhật Bản (bổ sung 2023)',
 'Bộ Giáo dục, Văn hóa, Thể thao, Khoa học và Công nghệ Nhật Bản (MEXT)',
 'https://www.mext.go.jp/a_menu/syokuhinseibun/index.htm', '2026-12-14T00:00:00Z');

-- Each recipe portions the food as described by its source, using the published
-- nutrition of the ready-to-eat food per 100 g of edible weight.
-- USDA serving weights come from food_portion.csv. MEXT servings are 100 g catalog portions.
CREATE TEMP TABLE external_food_seed ON COMMIT DROP AS
SELECT ('41000000-0000-0000-0000-' || lpad(seed_no::text, 12, '0'))::uuid AS ingredient_id,
       ('40000000-0000-0000-0000-' || lpad(seed_no::text, 12, '0'))::uuid AS recipe_id,
       source.id AS source_id, source.title AS source_title,
       lookup_id, name, category, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, serving_g,
       dessert, allergens::jsonb AS allergens,
       CASE source_no
           WHEN 5 THEN 'FDC ' || item_code || ' · FNDDS ' || food_code ||
               ' · https://fdc.nal.usda.gov/food-details/' || item_code || '/nutrients'
           WHEN 6 THEN 'MEXT ' || food_code ||
               ' · https://fooddb.mext.go.jp/details/details.pl?ITEM_NO=' || item_code
       END AS source_locator
FROM (VALUES
 (15, 5, 'usda-fdc-2705968', '2705968', '24123301', 'Ức gà nướng không sốt, bỏ da', 'Thịt', 'Đã nướng, bỏ da', 176, 29.62, 5.45, 0.00, 120, FALSE, '[]'),
 (16, 5, 'usda-fdc-2706363', '2706363', '26319130', 'Tôm hấp hoặc luộc', 'Hải sản', 'Đã hấp hoặc luộc, phần ăn được', 90, 17.19, 1.28, 1.15, 135, FALSE, '["CRUSTACEAN"]'),
 (17, 5, 'usda-fdc-2709645', '2709645', '72201211', 'Bông cải xanh nấu chín', 'Rau củ', 'Đã nấu chín, không thêm chất béo', 41, 2.67, 0.35, 6.51, 155, FALSE, '[]'),
 (18, 5, 'usda-fdc-2709699', '2709699', '73403010', 'Khoai lang nướng', 'Rau củ', 'Đã nướng, không thêm chất béo', 82, 1.64, 0.39, 17.98, 150, FALSE, '[]'),
 (19, 5, 'usda-fdc-2709242', '2709242', '63129010', 'Xoài tươi', 'Trái cây', 'Tươi, phần ăn được', 60, 0.82, 0.38, 14.98, 165, TRUE, '[]'),
 (20, 5, 'usda-fdc-2709260', '2709260', '63141010', 'Dứa tươi', 'Trái cây', 'Tươi, phần ăn được', 60, 0.46, 0.21, 14.09, 56, TRUE, '[]'),
 (21, 5, 'usda-fdc-2709283', '2709283', '63223020', 'Dâu tây tươi', 'Trái cây', 'Tươi, phần ăn được', 36, 0.64, 0.22, 7.96, 150, TRUE, '[]'),
 (22, 6, 'mext-2023-06047', '6_06047_7', '06047', 'Bí đỏ Nhật luộc', 'Rau củ', 'Đã luộc, phần ăn được', 55, 1.90, 0.10, 13.30, 100, FALSE, '[]'),
 (23, 6, 'mext-2023-06016', '06_06016_7', '06016', 'Đậu nành non luộc', 'Đậu', 'Đã luộc, bỏ vỏ quả', 118, 11.50, 6.10, 8.90, 100, FALSE, '["SOY"]'),
 (24, 6, 'mext-2023-07109', '7_07109_7', '07109', 'Đu đủ chín', 'Trái cây', 'Tươi, bỏ vỏ và hạt', 33, 0.50, 0.20, 9.50, 100, TRUE, '[]')
) AS seed(seed_no, source_no, lookup_id, item_code, food_code, name, category, preparation_state,
          kcal, protein_g, fat_g, carbohydrate_g, serving_g, dessert, allergens)
JOIN data_sources source ON source.id = ('20000000-0000-0000-0000-00000000000' || source_no)::uuid;

INSERT INTO food_lookup (id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator)
SELECT lookup_id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator
FROM external_food_seed;

INSERT INTO ingredients (id, source_id, ingredient_key, version, name, category, preparation_state, allergen_flags, status)
SELECT ingredient_id, source_id, ingredient_id, 1, name, category, preparation_state, allergens, 'ACTIVE'
FROM external_food_seed;

INSERT INTO nutrient_values (ingredient_id, kcal, protein_g, fat_g, carbohydrate_g, source_locator)
SELECT ingredient_id, kcal, protein_g, fat_g, carbohydrate_g, source_locator
FROM external_food_seed;

INSERT INTO recipes (id, recipe_key, version, name, instructions, standard_servings, source_id, source_locator, status, is_dessert)
SELECT recipe_id, recipe_id, 1, name, 'Cân ' || serving_g || ' g phần ăn được ở trạng thái đã ghi.',
       1, source_id, source_locator, 'ACTIVE', dessert
FROM external_food_seed;

INSERT INTO recipe_ingredients (recipe_id, ingredient_id, quantity_g)
SELECT recipe_id, ingredient_id, serving_g FROM external_food_seed;
