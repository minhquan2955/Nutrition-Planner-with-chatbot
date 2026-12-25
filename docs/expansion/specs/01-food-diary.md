# Đặc tả Tính năng #01 — Nhật ký ăn uống thực tế (Food Diary) & Thực nạp trên Tổng quan

> **Liên kết:** [ROADMAP.md](../ROADMAP.md)  
> **Migration:** `V30__food_diary.sql`

---

## 1. Mục tiêu & Quy tắc nghiệp vụ
1. **Tách bạch Thực nạp và Dự kiến:** Số liệu *"Đã nạp"* và *"Còn lại"* chỉ tính từ bảng `food_diary_entries`, không lấy số liệu từ Thực đơn dự kiến (`meal_plan_days`) thay thế và không hiển thị số liệu giả khi chưa ghi.
2. **Tận dụng 180 món có ảnh thật:** Khi tìm & thêm món từ `food_lookup`, hiển thị ảnh thật (`image_url`) của từng món, tính chính xác `kcal`, `protein_g`, `carbohydrate_g`, `fat_g` theo khẩu phần gam thực tế.
3. **Ghi nhanh từ Thực đơn đã lưu:** Sao chép món của ngày (hoặc 1 bữa) từ `meal_plan_calendar` sang `food_diary_entries` kèm đủ kcal và P/C/F (tính từ `recipe_ingredients JOIN nutrient_values`). Sau khi ghi nhanh, sửa/xóa bản ghi Food Diary hoàn toàn độc lập với Thực đơn gốc.
4. **Múi giờ & Bảo mật:** Dùng múi giờ `Asia/Ho_Chi_Minh`. Toàn bộ `/api/v1/me/food-diary/**` yêu cầu xác thực, CSRF + `X-Session-Context` cho request ghi, và lọc tuyệt đối theo `account.id()`.

---

## 2. Cơ sở dữ liệu (`V30__food_diary.sql`)
Bảng `food_diary_entries`:
- `id UUID PRIMARY KEY`, `user_id UUID REFERENCES users(id) ON DELETE CASCADE`, `entry_date DATE NOT NULL`
- `meal_slot VARCHAR(32)` (`BREAKFAST`, `LUNCH`, `DINNER`, `SNACK`)
- `source_type VARCHAR(32)` (`FOOD_LOOKUP`, `MEAL_PLAN`)
- `food_lookup_id TEXT REFERENCES food_lookup(id) ON DELETE SET NULL`, `recipe_id UUID REFERENCES recipes(id) ON DELETE SET NULL`
- `item_name`, `image_url`, `unit` (`GRAM`, `SERVING`), `quantity_value`, `kcal`, `protein_g`, `carbohydrate_g`, `fat_g`, `note`, `created_at`, `updated_at`.

---

## 3. Hợp đồng API (`/api/v1/me/food-diary`)
- `GET /api/v1/me/food-diary?date=YYYY-MM-DD` → nhật ký ngày (`entryCount`, `totals`, `entries`).
- `GET /api/v1/me/food-diary/summary?endDate=YYYY-MM-DD&days=7` → tổng hợp theo chuỗi ngày liên tiếp (dùng cho biểu đồ tuần T2–CN cố định trên Dashboard và Báo cáo ở Tính năng #03).
- `POST /api/v1/me/food-diary` → thêm món từ `food_lookup` theo gam thực tế (`201`).
- `POST /api/v1/me/food-diary/import-meal-plan` → ghi nhanh từ thực đơn đã lưu (`201`, hoặc `404 MEAL_PLAN_NOT_FOUND`).
- `PATCH /api/v1/me/food-diary/{id}` → sửa khẩu phần / bữa / ghi chú và tính lại dinh dưỡng (`200`).
- `DELETE /api/v1/me/food-diary/{id}` → xóa bản ghi (`204`).
