# NutriPlan v2 — Lộ trình mở rộng 5 tính năng trọng tâm

> **Nhánh phát triển:** `v2` *(nhánh `main` giữ nguyên làm bản báo cáo TTCS ổn định, đã gồm 180 ảnh món ăn thật `V28`–`V29`)*  
> **Nguyên tắc:** Không sửa Chatbot (`rag/`), không sửa các tài liệu đặc tả gốc (`PLAN (1).md`, `Danh_sach_30_bang_CSDL.md`) và không sửa migration đã áp dụng (`V1`–`V29`). Làm dứt điểm từng tính năng một, test thật trên PostgreSQL và trình duyệt rồi mới sang tính năng tiếp theo.

---

## Tổng quan 5 tính năng

| # | Tính năng | Mục tiêu chính | Migration | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **01** | **Nhật ký ăn uống thực tế (Food Diary)** | Ghi món ăn thực tế đã tiêu thụ (gắn 180 ảnh món ăn thật), ghi nhanh từ Thực đơn đã lưu, nâng cấp Tổng quan hiển thị **Thực nạp vs Mục tiêu** & biểu đồ tuần cố định T2–CN | `V30__food_diary.sql` | `Hoàn thành` |
| **02** | **Danh sách đi chợ tự động (Grocery List)** | Tự động gom nguyên liệu theo gam từ Thực đơn đã lưu 1 ngày hoặc 7 ngày, có đánh dấu đã mua | Không cần | `Hoàn thành` |
| **03** | **Báo cáo dinh dưỡng (Reports)** | Tổng hợp Calories thực nạp vs Mục tiêu theo Ngày / Tuần / Tháng, tỷ lệ % Protein–Carb–Fat, mức độ tuân thủ (±10%) & xu hướng cân nặng | Không cần | `Hoàn thành` |
| **04** | **Công cụ dùng thử công khai** | Mở trang công khai chưa cần đăng nhập: `/foods` (tra cứu 180 món có ảnh) & `/calculator` (tính nhanh BMI/BMR/TDEE dùng lại `NutritionCalculator`) | Không cần | `Hoàn thành` |
| **05** | **Quản trị tối thiểu (Admin Ops)** | Mở rộng không gian Admin: thống kê tổng quan, quản lý tài khoản (`ACTIVE`/`LOCKED`), và thêm/sửa/xóa món trong `food_lookup` | Không cần | `Hoàn thành` |

---

## Quy trình hoàn thành (Definition of Done) cho mỗi tính năng
1. Có đặc tả ngắn tại `docs/expansion/specs/0X-*.md`.
2. Backend tách rõ Controller & Service, kiểm tra quyền sở hữu theo `account.id()`, có integration test chạy pass trên PostgreSQL 17 thật.
3. Frontend đạt `npm run typecheck`, `npm run lint`, `npm run build` (0 lỗi), chỉ dùng các icon có sẵn trong font `material-symbols.woff2`.
4. Kiểm thử thực tế trên `http://localhost:3000` qua Docker Compose trước khi chuyển sang tính năng kế tiếp.

---

## Tổng kết nghiệm thu nhánh `v2`
- **Backend (`.\mvnw.cmd verify`):** 106/106 PASS trên PostgreSQL 17 thật (`FoodDiaryApiTest`, `GroceryApiTest`, `ReportApiTest`, `PublicToolsApiTest`, `AdminOpsApiTest` cùng toàn bộ test Phase 1–3).
- **Frontend (`typecheck`, `lint`, `build`):** 0 lỗi, 0 cảnh báo.
- **Playwright E2E (`auth`, `landing`, `v2-expansion`) & 12 bước kiểm thử trực tiếp trên Chromium:** 100% PASS, 0 `pageerror`, 0 lỗi HTTP `5xx`, ảnh thật tải đủ (`naturalWidth > 0`), không tràn ngang ở 360 / 768 / 1440 px.
