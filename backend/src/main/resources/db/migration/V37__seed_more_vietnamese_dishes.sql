-- Viện Dinh dưỡng, Bảng thành phần thực phẩm Việt Nam (NXB Y học, 2017).
-- Use the food codes and printed pages from the main table, group 15.
-- Values are per 100 g edible portion; carbohydrate is CHOCDF.
INSERT INTO food_lookup (id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator)
SELECT 'vn2017-' || food_code, name, 'Đã chế biến', kcal, protein_g, fat_g, carbohydrate_g,
       'Bảng thành phần thực phẩm Việt Nam (2017)',
       'Bảng chính, nhóm 15, trang ' || printed_page || ', mã ' || food_code
FROM (VALUES
    (15014, 140, 'Bánh đúc nóng', 108, 3.90, 6.30, 8.95),
    (15015, 140, 'Bánh gai', 251, 4.70, 2.50, 52.30),
    (15019, 140, 'Bánh khoái', 159, 0.60, 10.20, 16.26),
    (15021, 142, 'Bánh khúc', 249, 4.10, 3.80, 49.70),
    (15030, 142, 'Bánh tẻ', 104, 1.50, 3.20, 17.23),
    (15031, 144, 'Bánh tôm', 204, 4.00, 10.80, 22.64),
    (15032, 144, 'Bánh trôi', 202, 2.80, 0.60, 46.37),
    (15038, 144, 'Bún nem', 120, 3.30, 3.90, 17.80),
    (15042, 144, 'Cháo lòng', 69, 1.40, 4.40, 6.00),
    (15044, 144, 'Cháo trai', 49, 2.20, 0.70, 8.40),
    (15045, 146, 'Chè bưởi', 73, 0.80, 0.41, 16.64),
    (15046, 146, 'Chè chuối', 82, 1.37, 0.87, 17.08),
    (15051, 146, 'Chè hạt sen', 75, 1.25, 0.13, 17.12),
    (15059, 148, 'Miến ngan', 65, 2.00, 2.40, 8.96),
    (15060, 148, 'Mì vằn thắn', 81, 2.60, 3.10, 10.58),
    (15062, 148, 'Nem lụi', 183, 6.70, 13.30, 9.07),
    (15064, 148, 'Nộm tai lợn', 119, 6.60, 6.30, 8.85),
    (15066, 148, 'Phở bò tái', 67, 4.30, 0.30, 11.80),
    (15068, 148, 'Thịt xiên nướng', 322, 26.50, 23.80, 0.54),
    (15071, 150, 'Xôi lạc', 246, 4.20, 4.30, 47.50)
) AS foods(food_code, printed_page, name, kcal, protein_g, fat_g, carbohydrate_g);
