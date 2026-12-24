# NutriPlan — Lộ trình xây dựng sản phẩm (Roadmap)

> **Tài liệu liên quan:**
> - Danh mục tính năng & ưu tiên: [PRODUCT_FEATURES.md](PRODUCT_FEATURES.md)
> - Thiết kế kiến trúc 3 phân hệ: [ARCHITECTURE_3_PORTALS.md](ARCHITECTURE_3_PORTALS.md)
> - Thư mục đặc tả chi tiết trước khi code từng Milestone: `docs/project/specs/` *(tạo dần theo từng Milestone)*

---

## Nguyên tắc thực hiện

1. **Xong dứt điểm từng Milestone:** Không nhảy sang Milestone sau khi Milestone hiện tại chưa đạt **Definition of Done (DoD)**.
2. **1 Milestone = 1 nhánh Git:** Tách nhánh từ `main` (ví dụ `feat/m1-three-portals`, `feat/m2-food-diary`), không làm ảnh hưởng bản gốc.
3. **Spec trước – Code sau:** Trước khi bắt đầu mỗi Milestone có thay đổi DB/API (từ M2 trở đi), tạo file `docs/project/specs/M<n>-<ten>.md` chốt schema SQL + hợp đồng API trước rồi mới code.
4. **Không viết lại cái đã xong:** Tái sử dụng toàn bộ module đã được kiểm chứng (`auth`, `profile`, `calculation`, `mealplan`, `foodlookup`, `rag`).
5. **Tách bạch dữ liệu thực tế và dự kiến:** Mọi chỉ số đã nạp trên Dashboard và Reports phải lấy từ **Food Diary** thực tế, không dùng số liệu dự kiến của Meal Plan thay thế và không dùng số liệu giả.

---

## Tổng quan 6 Milestone

| Milestone | Wave / Priority | Mục tiêu chính | Feature IDs | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **M1** | Wave 1 · `P0` | Tách khung 3 phân hệ Public / User / Admin (URL & Layout độc lập) | `PUB-09`, `PUB-10`, `PUB-11`, `USR-01`, `ADM-01`, `ADM-08` | `Đang kiểm thử` |
| **M2** | Wave 1 · `P0` | Xây dựng **Food Diary** & nâng cấp **User Dashboard** hiển thị thực nạp | `USR-05`, `USR-01` | `Chưa bắt đầu` |
| **M3** | Wave 1 · `P0` | Hoàn thiện **Admin MVP** (Dashboard tổng quan & Quản lý người dùng) | `ADM-01`, `ADM-02` | `Chưa bắt đầu` |
| **M4** | Wave 2 · `P1` | Tự chủ dữ liệu Admin (CRUD Food/Ingredient/Recipe, Audit, Jobs) & công cụ Public | `ADM-03`, `ADM-04`, `ADM-05`, `ADM-09`, `ADM-12`, `PUB-04`, `PUB-05`, `USR-10` | `Chưa bắt đầu` |
| **M5** | Wave 3 · `P1` | **Nutrition Reports P1** (ngày/tuần) & hoàn thiện chiều sâu User Website | `USR-11` (P1), `USR-07`, `USR-12` (US09), `USR-13`, `USR-15` | `Chưa bắt đầu` |
| **M6** | Wave 4 · `P2` | **Nutrition Reports P2**, Grocery List, cụm **CMS + Blog** đồng bộ & vận hành nâng cao | `USR-11` (P2), `USR-08`, `USR-14`, `ADM-07` + `PUB-06`/`PUB-07`, `ADM-06`, `ADM-10`, `ADM-13` | `Chưa bắt đầu` |

---

## Chi tiết từng Milestone

### M1 — Tách kiến trúc 3 phân hệ Public / User / Admin (`P0`)
**Mục tiêu:** Chuyển từ SPA đơn `/app` sang kiến trúc URL rõ ràng cho 3 phân hệ mà **không đổi Backend API**.

- [x] Tạo 3 Route Groups trong `frontend/app/`: `(public)`, `(user)` (`/app/*`), `(admin)` (`/admin/*`) theo [ARCHITECTURE_3_PORTALS.md](ARCHITECTURE_3_PORTALS.md).
- [x] Tách trang `/login` và `/register` (`PUB-09`) từ `auth-form.tsx`; giữ redirect an toàn nếu user đã đăng nhập.
- [x] Tạo 2 trang tĩnh `/privacy` (`PUB-10` — chính sách riêng tư & phạm vi dữ liệu gửi AI) và `/terms` (`PUB-11` — điều khoản & miễn trừ y khoa).
- [x] Bóc các màn hình trong `frontend/app/app/page.tsx` ra từng route độc lập: `/app/dashboard`, `/app/meals`, `/app/chat`, `/app/catalog`, `/app/metrics`, `/app/profile`, `/app/settings` (chuyển `/app` → `/app/dashboard`).
- [x] Tách layout `/admin` riêng khỏi sidebar User; đưa `rag-documents.tsx` sang `/admin/rag-documents` (`ADM-08`) và tạo khung `/admin` (`ADM-01`).
- [x] Thêm route guard phía client/layout: chưa đăng nhập → `/login`; `USER` vào `/admin/*` → chặn/chuyển về `/app/dashboard`; `ADMIN` vào `/admin/*` bình thường.

**Definition of Done (DoD):**
- Toàn bộ chức năng cũ (đăng nhập, hồ sơ, thực đơn, tra cứu, chat, quản trị PDF) hoạt động bình thường trên URL mới.
- `npm run typecheck`, `npm run lint`, `npm run build` trong `frontend/` đều đạt.
- Kiểm tra responsive 360 / 768 / 1440 px và nút Back/Forward của trình duyệt hoạt động đúng.

---

### M2 — Food Diary & Nâng cấp User Dashboard (`P0`)
**Mục tiêu:** Người dùng ghi nhận được lượng thực phẩm thực tế đã ăn mỗi ngày và thấy ngay số liệu thực nạp vs mục tiêu trên Dashboard.

- [ ] Viết đặc tả `docs/project/specs/M2-food-diary.md` (chốt schema `V28__food_diary.sql` và API `/api/v1/me/food-diary`).
- [ ] Tạo Flyway migration `V28__food_diary.sql` lưu bản ghi bữa ăn thực tế theo `(user_id, date, meal_slot)`, tham chiếu `food_lookup` hoặc `recipes`, lưu khẩu phần thực tế và snapshot `kcal`, `protein_g`, `carbohydrate_g`, `fat_g`.
- [ ] Xây dựng Backend module `fooddiary` (tách rõ `FoodDiaryController` + `FoodDiaryService`, kiểm tra quyền sở hữu theo `account.id()`):
  - Thêm món từ `food_lookup` với định lượng gam thực tế.
  - Ghi nhanh 1 bữa hoặc cả ngày từ `Meal Plan` đã lưu (chuyển thành bản ghi thực tế riêng, sửa/xóa độc lập với Meal Plan).
  - Sửa khẩu phần và xóa bản ghi; tính tổng kcal & P/C/F thực nạp theo ngày và 7 ngày gần nhất.
- [ ] Xây dựng màn hình `/app/diary` (`USR-05`).
- [ ] Nâng cấp `/app/dashboard` (`USR-01`) hiển thị đầy đủ: Calories mục tiêu, Calories đã nạp thực tế, Calories còn lại, Protein/Carb/Fat thực nạp, lượng nước, cân nặng, biểu đồ 7 ngày, thực đơn hôm nay và Checklist — phân biệt rõ *"Dự kiến (Thực đơn)"* và *"Thực nạp (Nhật ký)"*, không hiển thị số liệu giả khi chưa ghi.

**Definition of Done (DoD):**
- Có bộ integration test Backend (JUnit + PostgreSQL thật) kiểm tra CRUD Food Diary, tính kcal/Macro, ghi nhanh từ Meal Plan, cô lập 2 tài khoản.
- Có E2E test Playwright luồng ghi món → kiểm tra số liệu cập nhật đúng trên Dashboard → reload giữ nguyên.
- `.\mvnw.cmd verify` và `npm run build` đều đạt.

---

### M3 — Admin Website MVP: Dashboard & User Management (`P0`)
**Mục tiêu:** Admin có không gian quản trị thực thụ với số liệu vận hành và quản lý tài khoản người dùng.

- [ ] Viết đặc tả `docs/project/specs/M3-admin-mvp.md`.
- [ ] Xây dựng `GET /api/v1/admin/overview` (`ADM-01`): thống kê tổng số user (`ACTIVE`/`LOCKED`), số thực đơn tạo trong 7 ngày, số tác vụ lỗi, trạng thái kho PDF (`ACTIVE`/`READY`/`FAILED`) — tuyệt đối không lộ dữ liệu riêng tư.
- [ ] Xây dựng `/api/v1/admin/users` (`ADM-02`): danh sách phân trang + tìm theo email/tên, đổi trạng thái `ACTIVE` ↔ `LOCKED` (chặn tự khóa chính mình; khi `LOCKED`, `SessionService` lập tức chặn phiên đang mở).
- [ ] Xây dựng giao diện `/admin` (Dashboard tổng quan) và `/admin/users` (Quản lý tài khoản).

**Definition of Done (DoD):**
- Integration test xác minh: `USER` gọi `/api/v1/admin/**` nhận `403`; `ADMIN` khóa user A → token đang hoạt động của user A bị chặn ngay ở request kế tiếp; Admin không thể tự khóa chính mình.
- Đạt **MVP 3 phân hệ (`P0` hoàn thành 100%)**.

---

### M4 — Tự chủ dữ liệu Admin & Công cụ Public (`P1` đợt 1)
**Mục tiêu:** Admin quản lý được danh mục món ăn, giám sát lỗi, có nhật ký kiểm toán; khách vãng lai dùng thử được Tra cứu & Máy tính BMI/TDEE.

- [ ] Viết đặc tả `docs/project/specs/M4-admin-catalog-and-public.md` (chốt `V29__audit_logs.sql`).
- [ ] Xây dựng `Audit Logs` (`ADM-12`) ghi nhận mọi thao tác quản trị quan trọng (khóa/mở user, kích hoạt/thu hồi PDF, sửa danh mục món) + trang `/admin/audit-logs`.
- [ ] Xây dựng `Job Monitoring` (`ADM-09`): `GET /api/v1/admin/jobs/meal-plans` và `/rag-documents` xem trạng thái, lỗi, thời gian, lượt thử, trace ID + trang `/admin/jobs`.
- [ ] Xây dựng CRUD Admin cho `Food Lookup` (`ADM-03`), `Ingredients` (`ADM-04`), `Recipes` (`ADM-05`) trên các bảng sẵn có + UI `/admin/foods`, `/admin/ingredients`, `/admin/recipes`.
- [ ] Mở endpoint công khai read-only + rate limit cho `Public Food Lookup` (`PUB-04`, `/foods`) và `Public BMI/BMR/TDEE Calculator` (`PUB-05`, `/calculator`, dùng lại `NutritionCalculator`).
- [ ] Bổ sung integration test cho `DashboardController` (`USR-10` — `metric-history`) và tách SQL khỏi Controller sang Service.

**Definition of Done (DoD):**
- Test phân quyền & audit log đầy đủ cho mọi endpoint `/api/v1/admin/**`.
- Guest chưa đăng nhập dùng được `/foods` và `/calculator` mượt mà, không gọi được bất kỳ endpoint ghi dữ liệu nào.

---

### M5 — Nutrition Reports P1 & Chiều sâu User Website (`P1` đợt 2)
**Mục tiêu:** Khai thác dữ liệu `Food Diary` thành báo cáo hữu ích và hoàn thiện các tính năng người dùng còn thiếu.

- [ ] Viết đặc tả `docs/project/specs/M5-reports-and-user-depth.md`.
- [ ] Xây dựng **Nutrition Reports P1** (`USR-11`, `/app/reports`): báo cáo Calories theo ngày & tuần, so sánh Calories thực nạp vs mục tiêu, tổng hợp tỷ lệ Protein/Carb/Fat, biểu đồ cơ bản.
- [ ] Xây dựng **Recipe Library** (`USR-07`, `/app/recipes` + `GET /api/v1/recipes/{id}` xem đầy đủ nguyên liệu, định lượng, hướng dẫn, nguồn).
- [ ] Bổ sung **Conversation Management** (`USR-13`: đổi tên & xóa hội thoại của chủ tài khoản).
- [ ] Bổ sung **US09** trong `AI Assistant` (`USR-12`): mở chat từ một thực đơn đã lưu (`mealPlanId`) để Greenie giải thích dựa trên đúng món, khẩu phần và kcal đã lưu.
- [ ] Bổ sung yêu cầu xóa tài khoản trong `/app/settings` (`USR-15` / US12).

**Definition of Done (DoD):**
- Báo cáo P1 hiển thị chính xác theo dữ liệu `Food Diary`, kiểm chứng bằng test tổng hợp số liệu theo ngày/tuần.
- Các luồng xóa hội thoại và giải thích thực đơn kiểm tra chặt quyền sở hữu 2 tài khoản.

---

### M6 — Mở rộng dài hạn, CMS/Blog đồng bộ & Vận hành nâng cao (`P2`)
**Mục tiêu:** Hoàn thiện hệ sinh thái sản phẩm dài hạn sau khi toàn bộ P0 & P1 đã vận hành ổn định.

- [ ] **Nutrition Reports P2** (`USR-11`): báo cáo theo tháng, xu hướng cân nặng dài hạn, tỷ lệ ngày đạt mục tiêu.
- [ ] **Grocery List** (`USR-08`, `/app/grocery`): gom nguyên liệu từ thực đơn 1/7 ngày kèm đánh dấu đã mua.
- [ ] **Cụm đồng bộ CMS + Public Blog** (`ADM-07` + `PUB-06` + `PUB-07`): migration `articles` & `article_categories`, quản trị bài viết `/admin/articles` và trang đọc công khai `/blog`, `/blog/[slug]`.
- [ ] **Feedback Management** (`ADM-10`, US11): người dùng đánh giá câu trả lời Chatbot & chia sẻ bản chụp ngữ cảnh có thể thu hồi; Admin xử lý tại `/admin/feedback` (ghi Audit Log).
- [ ] **Nutrition Rule Management** (`ADM-06`), **System Settings** (`ADM-13` — chỉ đọc cấu hình an toàn, không lộ secret) và **Notification Center** (`USR-14`).

**Definition of Done (DoD):**
- Quy trình bài viết khép kín từ tạo nháp (Admin) → xuất bản → hiển thị trên `/blog`.
- Toàn bộ bộ test Backend (`.\mvnw.cmd verify`) và Frontend (`typecheck`, `lint`, `build`, `test:e2e`) đạt xanh.
