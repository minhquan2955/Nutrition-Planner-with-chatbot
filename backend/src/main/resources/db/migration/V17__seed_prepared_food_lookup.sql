-- Viện Dinh dưỡng, Bảng thành phần thực phẩm Việt Nam (NXB Y học, 2017), nhóm 15.
-- Values are per 100 g edible portion. Carbohydrate is CHOCDF (by difference, including fiber).
-- Use the printed pages and food codes from the main nutrient table.
INSERT INTO food_lookup (id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator)
SELECT 'vn2017-' || food_code, name, 'Đã chế biến', kcal, protein_g, fat_g, carbohydrate_g,
       'Bảng thành phần thực phẩm Việt Nam (2017)',
       'Bảng chính, nhóm 15, trang ' || printed_page || ', mã ' || food_code
FROM (VALUES
    (15002, 138, 'Bánh bèo', 118, 1.80, 4.20, 18.15),
    (15003, 138, 'Bánh bột lọc', 137, 6.80, 4.30, 17.74),
    (15006, 138, 'Bánh chưng', 181, 4.30, 4.20, 31.60),
    (15010, 138, 'Bánh cuốn nóng nhân thịt', 102, 2.10, 2.60, 17.65),
    (15017, 140, 'Bánh giò', 234, 2.80, 17.50, 16.30),
    (15023, 142, 'Bánh mì xíu mại', 189, 11.30, 7.50, 19.00),
    (15024, 142, 'Bánh mì patê', 266, 9.80, 11.00, 31.90),
    (15033, 144, 'Bún bò Nam Bộ', 81, 3.20, 0.60, 15.73),
    (15034, 144, 'Bún chả', 136, 6.10, 4.40, 17.90),
    (15035, 144, 'Bún cua', 53, 2.10, 0.90, 9.10),
    (15036, 144, 'Bún đậu', 151, 3.00, 6.40, 20.30),
    (15039, 144, 'Bún ốc', 62, 3.10, 0.70, 10.90),
    (15043, 144, 'Cháo sườn', 40, 1.50, 0.20, 8.00),
    (15056, 146, 'Cơm rang', 198, 6.00, 9.65, 21.85),
    (15058, 148, 'Miến lươn', 73, 2.40, 2.60, 9.92),
    (15063, 148, 'Nem rán', 145, 4.50, 7.70, 14.42),
    (15065, 148, 'Phở bò chín', 73, 5.20, 0.90, 11.10),
    (15067, 148, 'Phở gà', 73, 3.80, 1.00, 12.30),
    (15070, 150, 'Xôi gấc', 231, 3.10, 0.80, 52.90),
    (15073, 150, 'Xôi xéo', 254, 4.30, 3.70, 50.90)
) AS foods(food_code, printed_page, name, kcal, protein_g, fat_g, carbohydrate_g);
