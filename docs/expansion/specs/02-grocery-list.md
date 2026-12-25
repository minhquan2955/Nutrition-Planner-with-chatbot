# Đặc tả Tính năng #02 — Danh sách đi chợ tự động (Grocery List)

> **Liên kết:** [ROADMAP.md](../ROADMAP.md)  
> **Migration:** Không cần (tận dụng trực tiếp `meal_plan_calendar`, `meal_plan_days`, `meals`, `meal_plan_items`, `recipes`, `recipe_ingredients`, `ingredients`).

---

## 1. Mục tiêu & Quy tắc nghiệp vụ
1. **Gom nguyên liệu tự động từ Thực đơn đã lưu:** Chọn khoảng `1 ngày` hoặc `7 ngày` (mặc định tuần T2–CN hiện tại theo `Asia/Ho_Chi_Minh`), hệ thống đọc tất cả ngày đã lưu (`saved_day_id`) trong `meal_plan_calendar` của chính người dùng.
2. **Tính đúng khối lượng theo khẩu phần:** Với mỗi món ăn trong thực đơn, khối lượng từng nguyên liệu được tính theo công thức:
   $$\text{total\_g} = \sum \frac{\text{ri.quantity\_g} \times \text{item.serving\_multiplier}}{\text{r.standard\_servings}}$$
   Gom nhóm theo `ingredient_id` để cộng dồn các nguyên liệu trùng nhau qua nhiều bữa / nhiều ngày, kèm danh sách tên món sử dụng nguyên liệu đó.
3. **Đánh dấu đã mua & Sao chép nhanh:** Giao diện hỗ trợ tích chọn từng nguyên liệu đã mua (lưu cục bộ theo khoảng ngày), lọc ẩn/hiện món đã mua, và nút **Sao chép danh sách** dạng văn bản gọn để gửi Zalo/Ghi chú khi đi chợ.
4. **Bảo mật:** `/api/v1/me/grocery-list` yêu cầu xác thực và lọc tuyệt đối theo `account.id()`.

---

## 2. Hợp đồng API (`/api/v1/me/grocery-list`)
- `GET /api/v1/me/grocery-list?startDate=YYYY-MM-DD&dayCount=7` (`dayCount` từ `1` đến `14`, mặc định `7`):
  - Trả về: `startDate`, `endDate`, `dayCount`, `daysCovered`, `totalItems`, `items[]` gồm `ingredientId`, `name`, `preparationState`, `totalGrams`, `recipeNames[]`.
