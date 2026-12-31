# NutriPlan — Nhiệm vụ & Tổng quan Hệ thống

Tài liệu này mô tả rõ **nhiệm vụ của hệ thống**, **kiến trúc kỹ thuật**, **phân tách phạm vi giữa nhánh `main` và nhánh `v2`**, cùng **bản đồ API & CSDL** để giảng viên, thành viên nhóm và các trợ lý AI (Claude, Cursor, Gemini…) nắm bắt toàn bộ dự án trong vài phút.

> **Lưu ý về tài liệu gốc:** Các tài liệu đặc tả ban đầu của đồ án Thực tập cơ sở (`docs/PLAN (1).md`, `docs/Danh_sach_30_bang_CSDL.md`, `docs/Ke_hoach_TTCS_6_phase_va_User_Story.md`, `docs/Bao_cao_TTCS_FINAL.docx`) được giữ nguyên vẹn để đối chiếu với bản gốc trên nhánh `main`.

---

## 1. Nhiệm vụ của hệ thống

**NutriPlan** là nền tảng web tiếng Việt hỗ trợ cá nhân hóa dinh dưỡng và theo dõi sức khỏe hằng ngày, giải quyết 4 bài toán thực tế:

1. **Ước tính nhu cầu dinh dưỡng cá nhân:** Tính chỉ số BMI, BMR/REE (Mifflin–St Jeor), TDEE, mức kcal mục tiêu, tỷ lệ Protein–Carb–Fat, lượng nước khuyến nghị và **lộ trình cân nặng mục tiêu** (số kg còn lại + ước tính số tuần theo `1 kg ≈ 7.700 kcal`).
2. **Lập thực đơn & chuẩn bị nguyên liệu:** Gợi ý thực đơn AI 1 ngày hoặc 7 ngày theo mục tiêu kcal, cho phép chỉnh sửa thủ công từng bữa và **tự động gom khối lượng nguyên liệu thành Danh sách đi chợ**.
3. **Theo dõi thực tế & đánh giá tuân thủ:** Tách bạch hoàn toàn giữa **Thực đơn dự kiến** và **Nhật ký ăn uống thực tế** (ghi theo gam từ 180 thực phẩm Việt Nam có ảnh thật), theo dõi cân nặng & lượng nước hằng ngày, tổng hợp **Báo cáo dinh dưỡng 1 / 7 / 30 ngày** (tỷ lệ tuân thủ ±10%).
4. **Tra cứu kiến thức dinh dưỡng có căn cứ:** Trợ lý AI **Greenie** trả lời dựa trên kho tài liệu PDF đã được quản trị viên đối chiếu & kích hoạt, kèm tên các tài liệu được trích dẫn; báo thiếu căn cứ thay vì suy đoán, không chẩn đoán y khoa hay kê đơn.

---

## 2. Phân tách vai trò người dùng

| Vai trò | Phạm vi truy cập | Chức năng chính |
| :--- | :--- | :--- |
| **Khách vãng lai** *(chưa đăng nhập)* | `/`, `/foods`, `/calculator` | Xem giới thiệu 6 tính năng, tra cứu 180 thực phẩm Việt Nam có ảnh thật, tính nhanh BMI/BMR/TDEE & lộ trình cân nặng mục tiêu. |
| **Người dùng (`ROLE_USER`)** | `/app` (`?tab=...`) | Chỉ số & Hồ sơ dinh dưỡng (BMI/TDEE/Cân nặng mục tiêu), Tài khoản (ảnh đại diện, bảo mật, nhắc checklist), Tổng quan (biểu đồ tuần chọn ngày cho thực nạp, nhật ký ăn và thực đơn, Product Tour `Hướng dẫn`, slideshow món ăn, Theo dõi sức khỏe 2 tab, Checklist), Nhật ký ăn uống, Danh sách đi chợ, Báo cáo 1/7/30 ngày, Thực đơn AI/thủ công 1–7 ngày, Tra cứu, Trợ lý Greenie. |
| **Quản trị viên (`ROLE_ADMIN`)** | `/app?tab=admin`, `/app?tab=documents` | Thống kê tổng quan vận hành, quản lý tài khoản (`ACTIVE`/`LOCKED`, thu hồi phiên tức thì), CRUD danh mục thực phẩm `food_lookup`, nạp/duyệt/kích hoạt/thu hồi kho tài liệu PDF RAG. *Không được tự do xem hồ sơ sức khỏe hay hội thoại riêng của người dùng.* |

---

## 3. Phân tách phạm vi nhánh `main` (v1) và nhánh `v2`

| Nhánh | Phạm vi & Mục đích |
| :--- | :--- |
| **`main` (`v1.0-ttcs`)** | Bản nền tảng ổn định cho báo cáo Thực tập cơ sở: Xác thực phiên & CSRF, Hồ sơ & Chỉ số (`V1`–`V20`), Thực đơn AI & Chỉnh tay, Chatbot RAG dẫn nguồn PDF + Hybrid Search (`V26`–`V27`), 180 ảnh thực phẩm thật (`V28`–`V29`). |
| **`v2`** | Bản mở rộng hoàn thiện sản phẩm: 5 tính năng mới (**Nhật ký ăn uống thực tế**, **Danh sách đi chợ**, **Báo cáo 1/7/30 ngày**, **Công cụ công khai `/foods` & `/calculator`**, **Quản trị hệ thống**), **Cân nặng mục tiêu (`V32`)**, **Product Tour `Hướng dẫn` 6 bước**, **Slideshow ảnh món ăn thật**, **3 khung 6 ảnh thực tế trên Trang chủ**, **điều hướng `?tab=` hỗ trợ Trở về/Tiến tới**, và **`OPENAI_FALLBACK_MODELS`** tự chuyển model khi gặp `429`. |

---

## 4. Kiến trúc & Công nghệ

Next.js đóng gói Be Vietnam Pro và Lora từ Fontsource. Trình duyệt tải tệp WOFF2 cùng origin với ứng dụng. Tiêu đề chính trang chủ dùng Lora 600, các màn hình nghiệp vụ dùng Be Vietnam Pro.

```mermaid
flowchart LR
    Browser[Trình duyệt] --> Gateway[Nginx :3000]
    Gateway --> Frontend[Next.js 16 · React 19 · TS]
    Gateway --> Backend[Spring Boot 3.5 · Java 21 · JDBC]
    Backend --> DB[(PostgreSQL 17 + pgvector)]
    Backend --> RAGStorage[Kho tệp PDF cục bộ]
    Backend --> AI[OpenAI / Gemini API qua Spring AI]
```

### Bản đồ mã nguồn chính
- **Frontend (`frontend/`):**
  - Trang công khai: `app/page.tsx`, `app/feature-grid.tsx`, `app/landing-sections.tsx`, `app/foods/page.tsx`, `app/calculator/page.tsx`, `app/public-shell.tsx`.
  - Không gian ứng dụng (`/app`): `app/app/page.tsx` (điều hướng `?tab=` đồng bộ `history.pushState`/`popstate`), `app/dashboard.tsx`, `app/product-tour.tsx`, `app/metric-tracker.tsx`, `app/food-diary.tsx`, `app/grocery-list.tsx`, `app/reports.tsx`, `app/meal-calendar.tsx`, `app/manual-meal-editor.tsx`, `app/catalog.tsx`, `app/chat.tsx`, `app/admin-ops.tsx`, `app/rag-documents.tsx`.
  - Thư viện dùng chung: `lib/api.ts`, `lib/recipe-images.ts` (ánh xạ 24 công thức → PNG), `lib/vietnamese-search.ts`, `app/icons.tsx` (hệ thống icon SVG `lucide-react`, nét `1.8`).
- **Backend (`backend/src/main/java/vn/nutrition/`):**
  - `auth/` (JWT HttpOnly cookie, session server-side, CSRF, `X-Session-Context`), `profile/` & `calculation/` (`ProfileService`, `NutritionCalculator`, `DashboardController`, `ChecklistController`), `foodlookup/`, `fooddiary/`, `grocery/`, `report/`, `pub/`, `admin/`, `mealplan/`, `rag/`, `common/` (`OpenAiEndpoint` hỗ trợ cả OpenAI & Gemini + fallback `429`).

---

## 5. Nhóm API chính (`/api/v1`)

| Nhóm endpoint | Quyền | Mô tả |
| :--- | :--- | :--- |
| `/api/v1/public/foods`, `/api/v1/public/calculator` | Công khai | Tra cứu 180 thực phẩm và máy tính BMI/BMR/TDEE không cần đăng nhập (miễn kiểm tra `X-Session-Context`). |
| `/api/v1/auth/**`, `/api/v1/me/avatar` | Công khai / User | Đăng ký, đăng nhập, đăng xuất, CSRF token, thông tin tài khoản, đổi mật khẩu, tải lên/xóa ảnh đại diện (`PNG/JPG/WebP ≤ 5 MB`). |
| `/api/v1/me/profile`, `/me/metric-history`, `/me/checklists/**` | User | Hồ sơ + Cân nặng mục tiêu (optimistic lock `expectedVersion`), nhật ký cân nặng/nước, checklist theo chuỗi. |
| `/api/v1/me/food-diary/**` | User | CRUD nhật ký ăn uống thực tế, tổng hợp theo ngày/tuần, ghi nhanh từ thực đơn đã lưu. |
| `/api/v1/me/grocery-list` | User | Tự động gom khối lượng nguyên liệu từ thực đơn đã lưu (1 / 2 / 3 / 7 ngày từ hôm nay, kèm chi tiết phân bổ từng ngày/bữa/món). |
| `/api/v1/me/reports/nutrition` | User | Báo cáo 1 / 7 / 30 ngày: kcal trung bình, tuân thủ ±10%, tỷ lệ Macro, cân nặng & nước. |
| `/api/v1/meal-plans/**`, `/api/v1/meal-plan-jobs/**`, `/api/v1/food-lookup` | User | Tạo thực đơn AI bất đồng bộ (1 & 7 ngày), chỉnh sửa thủ công, tra cứu thực phẩm. |
| `/api/v1/conversations/**` | User | Hội thoại Greenie RAG, hiển thị tên tài liệu trích dẫn, tạo thực đơn trong hội thoại. |
| `/api/v1/admin/**`, `/api/v1/admin/rag-documents/**` | Admin | Thống kê hệ thống, khóa/mở tài khoản, CRUD `food_lookup`, quản lý vòng đời PDF RAG. |

---

## 6. Các Migration mở rộng (`V28`–`V37`)

| Phiên bản | Tệp migration | Thay đổi chính |
| :--- | :--- | :--- |
| **V28–V29** | `V28__food_lookup_images.sql`, `V29__food_lookup_item_images.sql` | Bổ sung cột `image_url` và gắn ảnh thật cho toàn bộ 180 món tra cứu. |
| **V30** | `V30__chat_meal_decisions.sql` | Thêm cột `chat_decision` (`PENDING`/`ACCEPTED`/`REJECTED`) vào `meal_plan_jobs` để xác nhận trước khi lưu thực đơn 1 ngày từ chat. |
| **V31** | `V31__polish_recipe_names.sql` | Chuẩn hóa tên món `"Bánh chưng mẫu"` → `"Bánh chưng"` trong `recipes` và `meal_plan_items`. |
| **V32** | `V32__profile_target_weight.sql` | Thêm cột `target_weight_kg` vào `nutrition_profiles` (tự gán bằng `weight_kg` cho hồ sơ `MAINTAIN`). |
| **V33** | `V33__food_diary.sql` | Tạo bảng `food_diary_entries` lưu nhật ký ăn uống thực tế tách bạch với thực đơn dự kiến. |
| **V34** | `V34__user_avatar.sql` | Thêm cột `avatar_data`, `avatar_content_type`, `avatar_updated_at` vào `users` để hỗ trợ đổi/xóa ảnh đại diện người dùng. |
| **V35** | `V35__chat_read_context.sql` | Thêm cột `read_context` vào `chat_messages` để ghi nhận ngữ cảnh truy xuất cá nhân và phân tích chỉ số trong Greenie. |
| **V36** | `V36__seed_everyday_vn_foods.sql` | Bổ sung 7 món Việt quen thuộc hằng ngày (*Cơm trắng*, *Cơm gạo lứt*, *Cơm tấm sườn nướng*, *Bún chả Hà Nội*, *Thịt kho tàu*, *Canh chua cá*, *Đậu phụ rán*) kèm ảnh thật `480×480` vào `food_lookup` (nâng tổng lên 187 thực phẩm). |
| **V37** | `V37__seed_more_vietnamese_dishes.sql` | Bổ sung 20 món Việt từ bảng chính, nhóm 15, trang in 140–150. Danh mục 207 mục dùng chung cho tra cứu và câu trả lời trực tiếp của Greenie. Câu trả lời lấy số liệu theo 100 g phần ăn được và trả nguồn qua `catalogSource`. [Bảng thành phần thực phẩm Việt Nam (2017)](https://ru.scribd.com/document/654410839/Bang-thanh-phan-dinh-duong-Thuc-pham-VN-2017-27-4-17) |

### Truy xuất cá nhân trong Greenie (V35)

`ChatIntentResolver` nhận diện cục bộ các mẫu câu tiếng Việt phổ biến và dùng bộ phân loại có schema cho câu khác. `PersonalChat` đọc theo tài khoản đã xác thực từ ProfileService, metric_diary, food_diary_entries, lịch MealPlans và tác vụ thành công trong hội thoại. Mốc nước và kcal hiện tại lấy từ hồ sơ, kcal lúc lập lấy từ thực đơn. Câu trả lời cá nhân nằm trong lịch sử chat. V35 bổ sung read_context có thể để trống cho lượt cũ, chứa chủ đề và ngày ISO cho lượt mới. Bộ định tuyến nhận câu người dùng đã lọc cùng mã kết quả, không nhận bản ghi sức khỏe từ truy vấn.

Câu kết hợp tra cứu cá nhân và kiến thức có hai phần trả lời. Chỉ phần kiến thức sử dụng bằng chứng PDF. Sau RRF, Hybrid lọc ứng viên theo mã đơn trong câu gốc. Bộ truy xuất xét tối đa 50 ứng viên đã xếp hạng và chọn tối đa 5 nội dung khác nhau. Mỗi trích dẫn giữ ID của đoạn được chọn.

API hội thoại trả nguồn của câu trả lời trực tiếp từ danh mục trong trường `catalogSource`. Giao diện hiển thị trường này trong chú thích **Nguồn** dưới câu trả lời, kể cả khi mở lại hội thoại cũ.

### Phân tích chỉ số

`MetricAnalysis` truy vấn `metric_diary` theo chủ tài khoản và khoảng ngày, tách nhóm WEIGHT, WATER, SLEEP, STEPS và ENERGY. METRICS lấy tổng hợp. Một ngày chỉ trả các chỉ số có ghi vào ngày đó và so với lần gần nhất trong 27 ngày trước. Kỳ 2–28 ngày dùng số ngày có dữ liệu làm mẫu số và so sánh điểm đầu với điểm cuối. Cân nặng được đối chiếu theo khoảng cách tuyệt đối tới mục tiêu hiện tại. Hồ sơ thiếu metrics vẫn xem được nhật ký. Phân tích chạy trong backend, không dùng mô hình để tính số liệu. `read_context` bổ sung độ dài kỳ khi lớn hơn một ngày và vẫn đọc được lượt cũ.
