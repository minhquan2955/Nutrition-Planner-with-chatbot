# Đặc tả Tính năng #04 — Công cụ dùng thử công khai (`/foods`, `/calculator`)

> **Liên kết:** [ROADMAP.md](../ROADMAP.md)  
> **Migration:** Không cần (tái sử dụng `food_lookup`, `nutrition_rule_versions` và `NutritionCalculator`).

---

## 1. Mục tiêu & Quy tắc nghiệp vụ
1. **Không yêu cầu đăng nhập:** Khách vãng lai từ trang chủ `/` có thể truy cập trực tiếp:
   - `/foods` — Tra cứu 180 thực phẩm Việt Nam có dấu/không dấu kèm ảnh thật (theo 100 g phần ăn được).
   - `/calculator` — Máy tính nhanh BMI, BMR (REE), TDEE, kcal mục tiêu, Protein/Carb/Fat và lượng nước.
2. **Thống nhất công thức với hệ thống:** `/api/v1/public/calculator` dùng trực tiếp `NutritionCalculator.calculate(...)` với quy tắc `phase1-v1` trong CSDL. Người dưới 18 tuổi (tính theo ngày sinh tại `Asia/Ho_Chi_Minh`) nhận `adult = false`, `metrics = null` và thông báo rõ ràng.
3. **Không làm ảnh hưởng bảo mật hiện có:** Giữ nguyên `/api/v1/food-lookup` yêu cầu đăng nhập; mở riêng `/api/v1/public/**` với quyền `permitAll()` (vẫn bảo vệ CSRF cho POST, và miễn kiểm tra `X-Session-Context` vì là thao tác tính toán không ghi dữ liệu).

---

## 2. Hợp đồng API (`/api/v1/public`)
- `GET /api/v1/public/foods` → danh sách thực phẩm từ `food_lookup` (gồm `imageUrl`).
- `POST /api/v1/public/calculator` → nhận `birthDate`, `sexForFormula`, `heightCm`, `weightKg`, `activityLevel`, `goal`; trả về `adult`, `age`, `bmiCategory`, `metrics`, `ruleVersion`, `formulaName`, `sourceReference`.
