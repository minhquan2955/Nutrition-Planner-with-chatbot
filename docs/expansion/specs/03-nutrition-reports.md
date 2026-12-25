# Đặc tả Tính năng #03 — Báo cáo dinh dưỡng (Nutrition Reports)

> **Liên kết:** [ROADMAP.md](../ROADMAP.md)  
> **Migration:** Không cần (tổng hợp trực tiếp từ `food_diary_entries`, `metric_diary`, `nutrition_profiles` & `calculation_snapshots`).

---

## 1. Mục tiêu & Quy tắc nghiệp vụ
1. **Phạm vi thời gian:** Hỗ trợ 3 chế độ theo múi giờ `Asia/Ho_Chi_Minh`:
   - `day` (1 ngày), `week` (7 ngày gần nhất tới `endDate`), `month` (30 ngày gần nhất tới `endDate`).
2. **Chỉ dùng dữ liệu thật:** Trung bình kcal và Protein/Carb/Fat chỉ chia cho số ngày **có ghi Nhật ký ăn (`loggedDays`)**, tuyệt đối không lấy thực đơn dự kiến hay số liệu giả thay thế. Khi `loggedDays = 0`, trả `0` và trạng thái rỗng rõ ràng.
3. **Tỷ lệ % Macro:** Tính theo năng lượng thực tế (`Protein × 4`, `Carb × 4`, `Fat × 9`).
4. **Mức độ tuân thủ mục tiêu (±10%):** Khi người dùng có `targetKcal` từ hồ sơ hiện tại, phân loại từng ngày đã ghi thành:
   - `ON_TARGET`: `0.9 × targetKcal ≤ kcal ≤ 1.1 × targetKcal`
   - `UNDER`: `kcal < 0.9 × targetKcal`
   - `OVER`: `kcal > 1.1 × targetKcal`
5. **Xu hướng cân nặng & nước:** Đọc từ `metric_diary` trong cùng khoảng ngày, tính `weightStart`, `weightEnd`, `weightDelta` và trung bình lượng nước đã ghi.
6. **Bảo mật:** `/api/v1/me/reports/nutrition` yêu cầu đăng nhập và chỉ truy vấn dữ liệu của `account.id()`.

---

## 2. Hợp đồng API
- `GET /api/v1/me/reports/nutrition?range=day|week|month&endDate=YYYY-MM-DD`
