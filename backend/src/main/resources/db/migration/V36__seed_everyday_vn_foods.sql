-- Everyday Vietnamese cooked dishes and staples (per 100 g edible portion)
-- Values cross-checked against Vietnamese Food Composition Table (2007/2017) and USDA FoodData Central.
INSERT INTO food_lookup (id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator, image_url)
VALUES
('vn-everyday-01', 'Cơm trắng', 'Đã nấu chín', 130, 2.7, 0.3, 28.2, 'USDA FoodData Central / Viện Dinh dưỡng', 'Cơm gạo trắng nấu chín (100 g)', '/foods/items/vn-everyday-01.png'),
('vn-everyday-02', 'Cơm gạo lứt', 'Đã nấu chín', 112, 2.6, 0.9, 23.5, 'USDA FoodData Central / Viện Dinh dưỡng', 'Cơm gạo lứt nấu chín (100 g)', '/foods/items/vn-everyday-02.png'),
('vn-everyday-03', 'Cơm tấm sườn nướng', 'Đã chế biến', 185, 9.8, 6.4, 22.1, 'Bảng thành phần thực phẩm Việt Nam (2017)', 'Món ăn chế biến sẵn (100 g)', '/foods/items/vn-everyday-03.png'),
('vn-everyday-04', 'Bún chả Hà Nội', 'Đã chế biến', 142, 8.2, 5.1, 15.8, 'Bảng thành phần thực phẩm Việt Nam (2017)', 'Món ăn chế biến sẵn (100 g)', '/foods/items/vn-everyday-04.png'),
('vn-everyday-05', 'Thịt kho tàu', 'Kho chín', 246, 14.5, 19.2, 3.8, 'Bảng thành phần thực phẩm Việt Nam (2017)', 'Món mặn truyền thống (100 g)', '/foods/items/vn-everyday-05.png'),
('vn-everyday-06', 'Canh chua cá', 'Nấu chín', 46, 4.9, 1.4, 3.5, 'Bảng thành phần thực phẩm Việt Nam (2017)', 'Món canh truyền thống (100 g)', '/foods/items/vn-everyday-06.png'),
('vn-everyday-07', 'Đậu phụ rán', 'Chiên vàng', 214, 14.2, 16.4, 2.5, 'Bảng thành phần thực phẩm Việt Nam (2017)', 'Đậu phụ chiên chín (100 g)', '/foods/items/vn-everyday-07.png')
ON CONFLICT (id) DO NOTHING;
