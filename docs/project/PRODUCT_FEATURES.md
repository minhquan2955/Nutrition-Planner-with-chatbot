# NutriPlan — Master Product Feature Matrix

> **Tài liệu nguồn đối chiếu:** Báo cáo Audit mã nguồn hiện tại (`backend/src/main/java/vn/nutrition/`, `frontend/app/`, `backend/src/main/resources/db/migration/V1..V27`), [README.md](../../README.md), [AGENTS.md](../../AGENTS.md), [Ke_hoach_TTCS_6_phase_va_User_Story.md](../Ke_hoach_TTCS_6_phase_va_User_Story.md), [PHASE1.md](../PHASE1.md), [PHASE2.md](../PHASE2.md), [PHASE3.md](../PHASE3.md).
>
> **Nguyên tắc lập bảng:** Không đánh dấu `EXISTING` nếu chưa có kiểm chứng bằng test tự động hoặc luồng chạy đã xác minh. Tận dụng tối đa schema/API đã có, không tạo bảng hoặc endpoint trùng lặp.

---

## Quy ước ký hiệu

- **Current Status:**
  - `EXISTING`: Đã triển khai và đã được kiểm chứng hoạt động (qua JUnit/PostgreSQL thật và/hoặc Playwright E2E).
  - `PARTIAL`: Đã có một phần (thiếu CRUD, thiếu UI/API tách biệt, hoặc có code nhưng chưa có test tự động riêng).
  - `NEW`: Chưa triển khai (cần xây mới Frontend, Backend và/hoặc Database).
  - `IMPROVEMENT`: Đã hoạt động nhưng cần nâng cấp/tái cấu trúc để đáp ứng kiến trúc 3 phân hệ độc lập.
  - `OUT_OF_SCOPE`: Chưa đưa vào phạm vi triển khai ở phiên bản hiện tại.
- **Priority:**
  - `P0`: Bắt buộc để nền tảng 3 phân hệ vận hành thực tế (MVP).
  - `P1`: Quan trọng, hoàn thiện trải nghiệm sản phẩm và vận hành quản trị.
  - `P2`: Mở rộng giá trị sau khi P0/P1 ổn định.

---

## 1. Master Feature Matrix

### Phần A — Public Website (`PUB-*`)

| Feature ID | Module | Feature | Actor | Frontend | Backend | Database | Current Status | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PUB-01` | Landing Page | Trang chủ giới thiệu sản phẩm, hero, CTA tới `/app` | Guest | `frontend/app/page.tsx`, `landing-chrome.tsx`, `landing-motion.tsx` | Không cần | Không cần | `EXISTING` *(đã kiểm chứng qua `frontend/e2e/landing.spec.ts`)* | `P0` |
| `PUB-02` | About | Mục Giới thiệu NutriPlan & đội ngũ | Guest | Section `#gioi-thieu` trong `landing-sections.tsx` + redirect `/gioi-thieu` (`next.config.ts`) | Không cần | Không cần | `EXISTING` *(đã kiểm chứng qua `landing.spec.ts`; có thể giữ dạng section hoặc tách route `/about`)* | `P1` |
| `PUB-03` | Features | Trình bày nhóm tính năng cốt lõi (Chỉ số, Thực đơn, Greenie) | Guest | `frontend/app/feature-grid.tsx`, `page.tsx` | Không cần | Không cần | `EXISTING` *(đã kiểm chứng qua `landing.spec.ts`)* | `P0` |
| `PUB-04` | Public Food Lookup | Tra cứu thực phẩm công khai trên 100 g phần ăn được (chưa cần đăng nhập) | Guest | Chưa có route công khai *(hiện `catalog.tsx` chỉ nằm trong `/app` sau đăng nhập)* | Hiện `GET /api/v1/food-lookup` bắt buộc `.authenticated()` (`SecurityConfig.java:49`); cần mở read-only hoặc thêm `/api/v1/public/food-lookup` kèm rate limit | Tái sử dụng bảng `food_lookup` (`V14`–`V23`, 120+ món) | `PARTIAL` *(dữ liệu & UI tra cứu đã có, nhưng chưa mở cho Guest)* | `P1` |
| `PUB-05` | BMI/BMR/TDEE Calculator | Công cụ tính thử BMI/REE/TDEE/Macro nhanh không cần đăng nhập + CTA lưu hồ sơ | Guest | Chưa có route công khai *(hiện `components.tsx` yêu cầu đăng nhập)* | Có sẵn lõi thuần `NutritionCalculator.java` + quy tắc `nutrition_rule_versions`; cần thêm `POST /api/v1/public/calculate` (stateless, không ghi DB) | Tái sử dụng `nutrition_rule_versions` (`V1`) | `PARTIAL` *(lõi tính toán đã kiểm chứng trong `NutritionCalculatorTest`, chưa mở endpoint & trang công khai)* | `P1` |
| `PUB-06` | Nutrition Blog | Trang danh sách bài viết kiến thức dinh dưỡng có lọc danh mục/tìm kiếm | Guest | Chưa có | Chưa có | Chưa có bảng `articles` / `article_categories` | `NEW` | `P2` |
| `PUB-07` | Article Detail | Trang chi tiết bài viết dinh dưỡng (SEO, nguồn trích dẫn) | Guest | Chưa có | Chưa có | Phụ thuộc bảng `articles` (`PUB-06`) | `NEW` | `P2` |
| `PUB-08` | FAQ | Câu hỏi thường gặp (phạm vi gợi ý, dị ứng, thiếu nguồn RAG) | Guest | Section `#cau-hoi-thuong-gap` trong `landing-sections.tsx` + redirect `/cau-hoi-thuong-gap` | Không cần | Không cần | `EXISTING` *(đã kiểm chứng qua `landing.spec.ts`)* | `P0` |
| `PUB-09` | Login / Register | Đăng nhập, đăng ký email chuẩn hóa, kiểm tra mật khẩu | Guest | `frontend/app/auth-form.tsx` *(hiện nhúng trong `/app`, chưa tách URL `/login`, `/register`)* | `AuthController.java` (`/auth/login`, `/auth/register`, `/auth/csrf`), `AuthService.java`, `SessionService.java` | `users`, `sessions` (`V1`, `V11`) | `IMPROVEMENT` *(chức năng đã kiểm chứng trong `Phase1ApiTest`, `auth.spec.ts`; cần tách route `/login`, `/register` khi tách 3 phân hệ)* | `P0` |
| `PUB-10` | Privacy Policy | Trang chính sách quyền riêng tư & phạm vi dữ liệu gửi tới AI (US12/FR-14) | Guest | Chưa có trang riêng | Không cần *(tĩnh)* | Không cần | `NEW` | `P0` |
| `PUB-11` | Terms of Service | Điều khoản sử dụng & miễn trừ trách nhiệm y khoa | Guest | Chưa có trang riêng *(mới có 1 dòng footer trong `app/page.tsx:216`)* | Không cần *(tĩnh)* | Không cần | `NEW` | `P0` |

---

### Phần B — User Website (`USR-*`)

| Feature ID | Module | Feature | Actor | Frontend | Backend | Database | Current Status | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `USR-01` | Dashboard | Trang tổng quan cá nhân hiển thị: Calories mục tiêu, Calories đã nạp thực tế, Calories còn lại, Protein/Carb/Fat, lượng nước, cân nặng, biểu đồ 7 ngày, thực đơn hôm nay và Checklist *(bắt buộc phân biệt dữ liệu dự kiến từ Meal Plan với dữ liệu thực tế từ Food Diary; không hiển thị số liệu giả)* | User | `frontend/app/dashboard.tsx` *(nằm trong `/app` state `dashboard`; chưa có URL `/app/dashboard` và chưa hiển thị số liệu thực nạp từ Food Diary)* | Tổng hợp từ `ProfileController`, `MealPlanController`, `DashboardController`, `ChecklistController` + cần nối `Food Diary` (`USR-05`) | Dùng chung các bảng hiện có + bảng `food_diary` (`USR-05`) | `IMPROVEMENT` *(giao diện hiện tại đã chạy; cần tách route `/app/dashboard`, nối dữ liệu thực tế từ Food Diary và tách lớp Service khỏi Controller)* | `P0` |
| `USR-02` | Nutrition Profile | Tạo, xem, sửa, xóa hồ sơ cơ bản theo phiên bản lạc quan (`expectedVersion`) | User | `ProfileForm` trong `frontend/app/components.tsx` | `ProfileController.java`, `ProfileService.java`, `ProfileInput.java` | `nutrition_profiles` (`V1`, `V4`, `V11`) | `EXISTING` *(đã kiểm chứng trong `Phase1ApiTest`, `phase1.spec.ts`)* | `P0` |
| `USR-03` | Nutrition Metrics | Tính và hiển thị BMI, REE/BMR, TDEE, kcal mục tiêu, Macro, nước (tuổi ≥ 18) | User | `MetricsDetails` trong `frontend/app/components.tsx` | `NutritionCalculator.java`, `GET /api/v1/me/metrics` | `nutrition_rule_versions`, `calculation_snapshots` (`V1`) | `EXISTING` *(đã kiểm chứng trong `NutritionCalculatorTest`, `Phase1ApiTest`)* | `P0` |
| `USR-04` | Meal Planner | Tạo thực đơn AI 1 hoặc 7 ngày bất đồng bộ (JSON Schema), xem lịch, so sánh/ghi đè, lập/sửa thủ công | User | `meal-calendar.tsx`, `meal-plan.tsx`, `manual-meal-editor.tsx` | `MealPlanController.java`, `MealPlans.java`, `MealPlanWorker.java`, `OpenAiMealPlanner.java`, `MealSuggestion.java` | `meal_plan_jobs`, `meal_plans`, `meal_plan_days`, `meal_plan_meals`, `meal_plan_items`, `meal_plan_calendar` (`V5`, `V12`, `V16`, `V18`, `V21`) | `EXISTING` *(đã kiểm chứng với Mock AI trong `MealPlanApiTest`, `MealSuggestionTest`, `OpenAiMealPlannerTest`, `phase2.spec.ts`; **chưa xác minh** độ lệch kcal 30 hồ sơ với AI thương mại thật)* | `P0` |
| `USR-05` | Food Diary | Nhật ký bữa ăn thực tế cốt lõi: ghi nhận thực phẩm theo ngày và bữa, nhập khẩu phần thực tế, thêm món từ Food Database, ghi nhanh từ Meal Plan đã lưu, tính Calories và Protein/Carb/Fat thực nạp, chỉnh sửa và xóa bản ghi *(không được lấy dữ liệu Meal Plan dự kiến thay cho Food Diary thực tế)* | User | Chưa có | Chưa có | Chưa có bảng `food_diary_entries` / `meal_intake_logs` *(hiện `metric_diary` chỉ lưu 1 con số `ENERGY`)* | `NEW` | `P0` |
| `USR-06` | Food Database | Tra cứu thành phần dinh dưỡng thực phẩm tiếng Việt có dấu / không dấu (100 g phần ăn được) | User | `frontend/app/catalog.tsx`, `lib/vietnamese-search.ts` | `FoodLookupController.java` (`GET /api/v1/food-lookup`) | `food_lookup` (`V14`, `V15`, `V17`, `V22`, `V23`) | `EXISTING` *(đã kiểm chứng trong `MealPlanApiTest`)* | `P0` |
| `USR-07` | Recipe Library | Xem danh sách và chi tiết công thức món ăn (nguyên liệu, định lượng, trạng thái sống/chín, hướng dẫn, nguồn) | User | Chưa có trang thư viện công thức riêng *(chỉ hiện danh sách chọn món trong `manual-meal-editor.tsx`)* | Có `GET /api/v1/recipes`, `GET /api/v1/foods` (`MealCatalog.java`); chưa có endpoint chi tiết từng công thức kèm danh sách nguyên liệu (`GET /api/v1/recipes/{id}`) | Đã có sẵn `recipes`, `recipe_ingredients`, `ingredients`, `nutrient_values`, `data_sources` (`V5`, `V6`, `V21`, `V22`) | `PARTIAL` *(DB & API list đã có; thiếu API detail và UI thư viện công thức)* | `P1` |
| `USR-08` | Grocery List | Tổng hợp danh sách đi chợ tự động theo thực đơn 1 ngày hoặc 7 ngày (gom định lượng `recipe_ingredients`) | User | Chưa có | Chưa có | Có thể tính trực tiếp từ `meal_plan_items` + `recipe_ingredients` + `ingredients` (chưa cần bảng mới nếu sinh động, hoặc thêm bảng đánh dấu đã mua) | `NEW` | `P2` |
| `USR-09` | Checklist | Checklist thói quen hằng ngày, quản lý nhiều mẫu checklist, chuỗi liên tiếp (streak) theo từng mẫu | User | `checklist.tsx`, `checklist-settings.tsx` | `ChecklistController.java` (`/api/v1/me/checklist`, `/settings`) | `daily_checklists`, `checklist_preferences` (`V19`, `V24`, `V25`) | `EXISTING` *(đã kiểm chứng E2E trong `frontend/e2e/checklist.spec.ts`; **chưa xác minh** bằng JUnit API test riêng)* | `P1` |
| `USR-10` | Health Tracking | Theo dõi 5 chỉ số (`WEIGHT`, `WATER`, `ENERGY`, `SLEEP`, `STEPS`) trong 28 ngày, đồng bộ cân nặng hôm nay về hồ sơ | User | `frontend/app/metric-tracker.tsx` | `DashboardController.java` (`/me/metric-history`, `/me/tracked-metric`) | `metric_diary`, `users.tracked_metric` (`V20`) | `PARTIAL` *(code & UI đã tồn tại, **chưa xác minh** bằng bộ test tự động riêng cho `DashboardController`)* | `P1` |
| `USR-11` | Nutrition Reports | **P1:** Báo cáo Calories theo ngày và tuần, Calories thực nạp so với mục tiêu, tổng hợp Protein/Carb/Fat, biểu đồ cơ bản *(phụ thuộc `USR-05` hoàn thiện)*.<br>**P2:** Báo cáo theo tháng, xu hướng cân nặng, mức độ tuân thủ mục tiêu, phân tích dài hạn. | User | Chưa có *(hiện chỉ có biểu đồ 1 chỉ số 28 ngày trong `metric-tracker.tsx`)* | Chưa có | Phụ thuộc `USR-05` (Food Diary), `metric_diary`, `calculation_snapshots`, `meal_plan_days` | `NEW` | `P1` (cơ bản) / `P2` (nâng cao) |
| `USR-12` | AI Assistant (Greenie) | Hỏi đáp tiếng Việt có trích dẫn mở đúng trang PDF (`#page=N`), Hybrid Search + RRF, trả lời nhanh từ danh mục, tạo & áp dụng thực đơn từ chat | User | `frontend/app/chat.tsx` | `ChatController.java`, `ChatConversations.java`, `ChatIntentResolver.java`, `CatalogChatAnswers.java`, `ChatMealChanges.java`, `RagRetriever.java`, `LexicalQueryBuilder.java`, `RagAi.java` | `chat_conversations`, `chat_messages`, `chat_sources`, `rag_chunks` (`V7`–`V10`, `V13`, `V26`, `V27`) | `IMPROVEMENT` *(lõi RAG & tạo thực đơn trong chat đã kiểm chứng trong `ChatApiTest`, `ChatIntentResolverTest`, `RagAiTest`, `RagHybridEvalTest`, `phase3.spec.ts`; còn thiếu luồng US09 giải thích thực đơn đã lưu theo `mealPlanId` và gửi phản hồi US11)* | `P0` |
| `USR-13` | Conversation Management | Tạo mới, liệt kê, mở lại, đổi tên, xóa hội thoại của chính chủ tài khoản | User | Tạo/liệt kê/mở lại trong `chat.tsx`; chưa có đổi tên & xóa | Có `GET/POST /conversations`, `GET /conversations/{id}`; chưa có `PATCH`/`DELETE /conversations/{id}` | `chat_conversations`, `chat_messages`, `chat_sources` (`V8`) | `PARTIAL` *(xem/tạo đã kiểm chứng trong `ChatApiTest`; thiếu đổi tên & xóa hội thoại)* | `P1` |
| `USR-14` | Notifications | Nhắc giờ hoàn thành checklist qua Notification API của trình duyệt & trung tâm thông báo trong ứng dụng | User | Có nhắc checklist phía trình duyệt trong `checklist-reminder.tsx` + cài giờ `checklist-settings.tsx` | Mới lưu `checklist_preferences.reminder_time` (`V24`); chưa có hệ thống thông báo server-side/inbox | `checklist_preferences` (`V24`); chưa có bảng `notifications` | `PARTIAL` *(nhắc checklist trình duyệt đã có; chưa có Notification Center / thông báo hệ thống)* | `P2` |
| `USR-15` | Account Settings | Cập nhật tên hiển thị/ngày sinh, đổi mật khẩu (thu hồi mọi phiên), đăng xuất, yêu cầu xóa tài khoản | User | `AccountDetailsForm`, `PasswordForm` trong `components.tsx` + `app/page.tsx` | `AuthController.java` (`GET/PUT /auth/me`, `POST /auth/change-password`, `POST /auth/logout`); chưa có yêu cầu xóa tài khoản (US12) | `users`, `sessions` (`V1`, `V11`) | `IMPROVEMENT` *(đổi mật khẩu & cập nhật tài khoản đã kiểm chứng trong `Phase1ApiTest`, `phase1.spec.ts`; thiếu yêu cầu xóa tài khoản)* | `P0` |

---

### Phần C — Admin Website (`ADM-*`)

| Feature ID | Module | Feature | Actor | Frontend | Backend | Database | Current Status | Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `ADM-01` | Admin Dashboard | Không gian `/admin` độc lập, thống kê tổng quan (số user, số thực đơn, trạng thái kho PDF, tỷ lệ lỗi AI) | Admin | Chưa có *(hiện Admin dùng chung `/app` và chỉ có 1 tab `Tài liệu RAG`)* | Chưa có endpoint tổng hợp `/api/v1/admin/overview` | Đọc tổng hợp từ các bảng hiện có (`users`, `meal_plan_jobs`, `rag_documents`, `chat_messages`) | `NEW` | `P0` |
| `ADM-02` | User Management | Danh sách người dùng, tìm kiếm, khóa/mở khóa tài khoản (`ACTIVE`/`LOCKED`), xem vai trò | Admin | Chưa có | Chưa có `/api/v1/admin/users/**` *(nhưng `SessionService` đã sẵn sàng chặn user bị `LOCKED` — đã test trong `Phase1ApiTest`)* | Đã có sẵn `users.role`, `users.status` (`V1`) | `PARTIAL` *(tầng DB & chặn phiên `LOCKED` đã kiểm chứng; thiếu API & UI quản trị)* | `P0` |
| `ADM-03` | Food Management | CRUD danh mục tra cứu thực phẩm (`food_lookup`: tên, trạng thái chế biến, kcal/P/C/F, nguồn) | Admin | Chưa có | Chưa có `/api/v1/admin/food-lookup/**` | Đã có sẵn bảng `food_lookup` (`V14`) | `NEW` | `P1` |
| `ADM-04` | Ingredient Management | CRUD nguyên liệu, giá trị dinh dưỡng (`nutrient_values`) và nguồn dữ liệu (`data_sources`) | Admin | Chưa có | Chưa có `/api/v1/admin/ingredients/**`, `/data-sources/**` | Đã có sẵn `data_sources`, `ingredients`, `nutrient_values` (`V1`, `V5`) | `NEW` | `P1` |
| `ADM-05` | Recipe Management | CRUD công thức mẫu, định lượng nguyên liệu, cờ tráng miệng (`is_dessert`), ngừng kích hoạt an toàn | Admin | Chưa có | Chưa có `/api/v1/admin/recipes/**` | Đã có sẵn `recipes`, `recipe_ingredients` (`V5`, `V21`) | `NEW` | `P1` |
| `ADM-06` | Nutrition Rule Management | Xem lịch sử & tạo phiên bản quy tắc tính toán mới (`parameters_json`), không sửa phiên bản đã dùng | Admin | Chưa có | Chưa có `/api/v1/admin/nutrition-rules/**` | Đã có sẵn `nutrition_rule_versions` (`V1`) | `NEW` | `P2` |
| `ADM-07` | Article / CMS Management | Tạo, sửa, xuất bản, ẩn bài viết dinh dưỡng phục vụ Public Blog (`PUB-06`, `PUB-07`) | Admin | Chưa có | Chưa có | Chưa có bảng `articles`, `article_categories` | `NEW` | `P2` |
| `ADM-08` | RAG Document Management | Nạp PDF (≤ 20 MB), chọn trang vật lý, bản chép đối chiếu, xem mẫu đoạn trích, kích hoạt & thu hồi | Admin | `frontend/app/rag-documents.tsx` *(hiện nhúng trong `/app`, cần chuyển sang `/admin/rag-documents`)* | `RagDocumentController.java`, `RagDocuments.java`, `RagDocumentWorker.java`, `RagPdf.java` (`/api/v1/admin/rag-documents/**`) | `rag_documents`, `rag_chunks` (`V7`, `V10`, `V26`) | `IMPROVEMENT` *(toàn bộ vòng đời đã kiểm chứng trong `RagDocumentApiTest`, `RagPdfTest`, `phase3.spec.ts`; cần chuyển sang layout `/admin` độc lập và bổ sung thay phiên bản tài liệu)* | `P0` |
| `ADM-09` | Job Monitoring | Giám sát tác vụ `meal_plan_jobs` và `rag_documents` (trạng thái, bước lỗi, thời gian, lượt thử, trace ID — không lộ dữ liệu riêng tư; US13/FR-18) | Admin | Chưa có | Chưa có `/api/v1/admin/jobs/**` | Đã có sẵn `meal_plan_jobs` (`V5`, `V12`), `rag_documents` (`V7`), `chat_messages.trace_id` (`V10`) | `NEW` | `P1` |
| `ADM-10` | Feedback Management | Tiếp nhận phản hồi câu trả lời Chatbot, chỉ xem bản chụp ngữ cảnh đã được user chia sẻ, cập nhật trạng thái xử lý (US11) | Admin | Chưa có | Chưa có | Chưa có bảng `chat_feedback`, `shared_context_snapshots`, `shared_message_snapshots` | `NEW` | `P2` |
| `ADM-11` | Notification Management | Gửi thông báo hệ thống / bảo trì tới người dùng | Admin | Chưa có | Chưa có | Chưa có bảng `notifications` | `OUT_OF_SCOPE` *(chưa cần ở giai đoạn hiện tại; có thể mở ở P2 sau khi có `USR-14`)* | `P2` |
| `ADM-12` | Audit Logs | Ghi nhận và tra cứu nhật ký thao tác quản trị (khóa user, kích hoạt/thu hồi PDF, sửa danh mục món, xem phản hồi chia sẻ) | Admin | Chưa có | Chưa có | Chưa có bảng `audit_logs` | `NEW` | `P1` |
| `ADM-13` | System Settings | Xem trạng thái cấu hình vận hành (AI endpoint/model hiện hành, `RAG_HYBRID_ENABLED`, `RAG_MINIMUM_SIMILARITY`, dung lượng kho PDF — chỉ đọc/an toàn, không lộ API key) | Admin | Chưa có | Chưa có *(hiện chỉ cấu hình qua biến môi trường `.env`)* | Không bắt buộc bảng mới cho chế độ read-only; cần bảng `system_settings` nếu cho chỉnh runtime | `NEW` | `P2` |

---

## 2. MVP Scope (Phạm vi ưu tiên để chạy thực tế 3 phân hệ)

### P0 — Bắt buộc (MVP để tách và vận hành trọn vẹn 3 phân hệ)
1. **Tách kiến trúc 3 phân hệ trên Frontend (Route Groups):**
   - `Public`: `/` (`PUB-01`, `PUB-03`, `PUB-08`), `/login`, `/register` (`PUB-09`), `/privacy` (`PUB-10`), `/terms` (`PUB-11`).
   - `User`: `/app/*` với các route độc lập cho Dashboard (`USR-01`), Profile (`USR-02`), Metrics (`USR-03`), Meal Planner (`USR-04`), **Food Diary (`USR-05`)**, Food Database (`USR-06`), AI Assistant (`USR-12`), Account Settings (`USR-15`).
   - `Admin`: `/admin/*` tách layout & middleware guard riêng khỏi User (`ADM-01`), di chuyển RAG Document Management (`ADM-08`) sang `/admin/rag-documents`, bổ sung User Management (`ADM-02` — danh sách & khóa/mở khóa `ACTIVE/LOCKED`).
2. **Hoàn thiện lõi theo dõi thực tế (`USR-05` + `USR-01`):**
   - Xây dựng **Food Diary (`USR-05`)** cho phép ghi nhận thực phẩm theo ngày/bữa, nhập khẩu phần thực tế, thêm từ Food Database, ghi nhanh từ Meal Plan đã lưu, tính kcal & P/C/F thực nạp, sửa/xóa bản ghi.
   - Nâng cấp **User Dashboard (`USR-01`)** hiển thị đầy đủ Calories mục tiêu, Calories đã nạp thực tế, Calories còn lại, P/C/F, nước, cân nặng, biểu đồ 7 ngày, thực đơn hôm nay và Checklist — tách bạch tuyệt đối dữ liệu dự kiến (Meal Plan) với dữ liệu thực tế (Food Diary), không hiển thị số liệu giả.
3. **Bảo vệ dữ liệu & kiểm thử:** Giữ nguyên toàn bộ test đạt trên PostgreSQL thật, bổ sung test cho Food Diary và test phân quyền `/admin/**` cho mọi API Admin mới.

### P1 — Quan trọng (Hoàn thiện vòng đời sản phẩm & tự chủ dữ liệu)
- **Public:** Public Food Lookup (`PUB-04`), Public BMI/BMR/TDEE Calculator (`PUB-05`), About (`PUB-02`).
- **User:** **Nutrition Reports giai đoạn P1 (`USR-11`)** (báo cáo Calories ngày/tuần, thực nạp vs mục tiêu, tổng hợp P/C/F, biểu đồ cơ bản — triển khai sau khi `USR-05` hoàn thiện), Recipe Library chi tiết (`USR-07`), Conversation Management đổi tên/xóa (`USR-13`), giải thích thực đơn trong Chatbot (US09 thuộc `USR-12`), hoàn thiện test tự động cho Health Tracking (`USR-10`) & Checklist (`USR-09`).
- **Admin:** CRUD Food (`ADM-03`), Ingredient (`ADM-04`), Recipe (`ADM-05`), Job Monitoring (`ADM-09`), Audit Logs (`ADM-12`).

### P2 — Phát triển sau khi P0 & P1 ổn định
- **Public & CMS (triển khai đồng bộ cùng 1 đợt):** Article/CMS Management (`ADM-07`) + Nutrition Blog (`PUB-06`) + Article Detail (`PUB-07`) để đảm bảo quy trình tạo – duyệt – xuất bản nội dung khép kín.
- **User nâng cao:** **Nutrition Reports giai đoạn P2 (`USR-11`)** (báo cáo tháng, xu hướng cân nặng, mức độ tuân thủ mục tiêu, phân tích dài hạn), Grocery List (`USR-08`), Notification Center (`USR-14`).
- **Admin nâng cao:** Nutrition Rule Management (`ADM-06`), Feedback Management (`ADM-10`), System Settings (`ADM-13`), Notification Management (`ADM-11` — hiện `OUT_OF_SCOPE`).

---

## 3. Module Dependency Matrix

| Module đích | Phụ thuộc bắt buộc (Hard Dependency) | Phụ thuộc mềm (Soft Dependency) | Ghi chú tái sử dụng (không tạo trùng lặp) |
| :--- | :--- | :--- | :--- |
| **Auth & RBAC** (`PUB-09`, `USR-15`) | Database `users`, `sessions` | — | Nền tảng gốc cho toàn bộ User Website và Admin Website (`SecurityConfig.java`) |
| **User Profile & Metrics** (`USR-02`, `USR-03`) | `Auth`, `NutritionCalculator`, `nutrition_rule_versions` | `Health Tracking` (đồng bộ cân nặng hôm nay) | Đã hoàn chỉnh; giữ nguyên `ProfileService` |
| **Public Calculator** (`PUB-05`) | `NutritionCalculator`, `nutrition_rule_versions` | `PUB-09` (CTA đăng ký để lưu) | Dùng lại trực tiếp `NutritionCalculator.java`, không viết lại công thức ở Frontend |
| **Public Food Lookup** (`PUB-04`) | `Food Database` (`food_lookup`) | `Admin Food Management` (`ADM-03`) | Tái sử dụng bảng `food_lookup`, chỉ tách endpoint public read-only + rate limit |
| **Meal Planner** (`USR-04`) | `User Profile & Metrics`, `Recipe` (`recipes`, `meal_catalog`), `OpenAiEndpoint` | `AI Assistant` (tạo/áp dụng thực đơn từ chat) | Đã hoàn chỉnh; không tạo bảng thực đơn mới |
| **Recipe Library** (`USR-07`) | `Ingredient` & `Recipe` (`recipes`, `recipe_ingredients`, `ingredients`, `nutrient_values`) | `Admin Recipe Management` (`ADM-05`) | Chỉ bổ sung `GET /api/v1/recipes/{id}` từ schema hiện có |
| **Food Diary** (`USR-05`) | `Auth`, `Food Database` (`food_lookup`) | `Meal Planner` (nhập nhanh từ thực đơn đã lưu), `Recipe Library` | Bổ sung migration riêng cho nhật ký bữa ăn thực tế; không dùng dữ liệu Meal Plan dự kiến thay thế |
| **Grocery List** (`USR-08`) | `Meal Planner` (`meal_plan_items`), `Recipe` (`recipe_ingredients`, `ingredients`) | — | Tính tổng hợp trực tiếp từ thực đơn 1 hoặc 7 ngày |
| **User Dashboard** (`USR-01`) | `Food Diary` (`USR-05`), `Meal Planner` (`USR-04`), `User Profile & Metrics` (`USR-02`, `USR-03`), `Health Tracking` (`USR-10`) | `Checklist` (`USR-09`), `Food Database` (`USR-06`) | Tách bạch rõ dữ liệu dự kiến (Meal Plan) và dữ liệu thực nạp (Food Diary); không hiển thị số liệu giả |
| **Nutrition Reports** (`USR-11`) | `Food Diary` (`USR-05`), `Health Tracking` (`USR-10`), `Nutrition Metrics` (`USR-03`) | `Checklist` (`USR-09`), `Meal Planner` (`USR-04`) | Reports P1 (ngày/tuần) chỉ triển khai sau khi `USR-05` hoàn thiện; Reports P2 mở rộng theo tháng & dài hạn |
| **AI Assistant** (`USR-12`, `USR-13`) | `Auth`, `RAG Document Management` (`rag_chunks`), `OpenAiEndpoint` | `Meal Planner`, `Food Database` (`CatalogChatAnswers`) | Đã có Hybrid Search (`RagRetriever`) & điều phối thực đơn (`ChatMealChanges`) |
| **Admin Food / Ingredient / Recipe** (`ADM-03`, `ADM-04`, `ADM-05`) | `Auth (ROLE_ADMIN)`, schema `food_lookup` / `ingredients` / `recipes` | `Audit Logs` (`ADM-12`) | Tái sử dụng 100% bảng DB hiện tại, không tạo bảng song song |
| **Admin User Management** (`ADM-02`) | `Auth (ROLE_ADMIN)`, `users`, `sessions` | `Audit Logs` (`ADM-12`) | Tận dụng cơ chế khóa `LOCKED` đã có trong `SessionService` |
| **Admin Job Monitoring** (`ADM-09`) | `Auth (ROLE_ADMIN)`, `meal_plan_jobs`, `rag_documents` | `chat_messages.trace_id` | Chỉ đọc thống kê vận hành, tuyệt đối không JOIN trả nội dung hồ sơ/hội thoại |
| **Public Blog & Article Detail** (`PUB-06`, `PUB-07`) | `Admin Article/CMS Management` (`ADM-07`) | — | Bắt buộc triển khai đồng bộ cùng 1 đợt với `ADM-07` ở `P2` |
| **Feedback Management** (`ADM-10`) | `AI Assistant` (`chat_messages`), `Auth (ROLE_ADMIN)` | `Audit Logs` (`ADM-12`) | Bắt buộc lưu bản chụp ngữ cảnh theo cơ chế đồng ý & thu hồi (US11) |

---

## 4. Implementation Priority (Lộ trình triển khai đề xuất)

1. **Wave 1 — Tách kiến trúc 3 phân hệ, Food Diary & hoàn thiện MVP (`P0`):**
   - Tách Next.js App Router thành 3 Route Group `(public)`, `(user)`, `(admin)` với layout và route guard độc lập (`PUB-09`, `USR-01`, `ADM-01`, `ADM-08`).
   - Thêm trang tĩnh `Privacy Policy` (`PUB-10`) và `Terms of Service` (`PUB-11`).
   - Xây dựng **`Food Diary` (`USR-05`)** (migration bảng nhật ký thực tế, CRUD bản ghi theo ngày/bữa, thêm từ `food_lookup`, nhập nhanh từ Meal Plan đã lưu, tính kcal & P/C/F thực nạp).
   - Nâng cấp **`User Dashboard` (`USR-01`)** hiển thị đủ Calories mục tiêu / thực nạp / còn lại, P/C/F, nước, cân nặng, biểu đồ 7 ngày, thực đơn hôm nay và Checklist (tách bạch dự kiến vs thực tế, không số liệu giả).
   - Xây dựng `Admin Dashboard` (`ADM-01`) và `Admin User Management` (`ADM-02` — khóa/mở khóa tài khoản).
2. **Wave 2 — Tự chủ dữ liệu quản trị & mở công cụ Public (`P1` đợt 1):**
   - Xây dựng `Audit Logs` (`ADM-12`), `Admin Job Monitoring` (`ADM-09`) và bộ CRUD danh mục `Food / Ingredient / Recipe` (`ADM-03`, `ADM-04`, `ADM-05`).
   - Mở `Public Food Lookup` (`PUB-04`) và `Public BMI/BMR/TDEE Calculator` (`PUB-05`) kèm rate limiting.
   - Bổ sung test tích hợp cho `DashboardController` (`USR-10`), `Food Diary` (`USR-05`) và toàn bộ API `/api/v1/admin/**` mới.
3. **Wave 3 — Báo cáo dinh dưỡng P1 & hoàn thiện chiều sâu User Website (`P1` đợt 2):**
   - Xây dựng **`Nutrition Reports` giai đoạn P1 (`USR-11`)** dựa trên dữ liệu thực từ `USR-05` (báo cáo Calories ngày/tuần, thực nạp vs mục tiêu, tổng hợp P/C/F, biểu đồ cơ bản).
   - Xây dựng `Recipe Library` chi tiết (`USR-07`), `Conversation Management` đổi tên/xóa (`USR-13`) và giải thích thực đơn đã lưu trong Chatbot (US09).
4. **Wave 4 — Phân tích dài hạn, CMS/Blog đồng bộ & vận hành nâng cao (`P2`):**
   - **`Nutrition Reports` giai đoạn P2 (`USR-11`)** (báo cáo tháng, xu hướng cân nặng, mức độ tuân thủ mục tiêu, phân tích dài hạn) và `Grocery List` (`USR-08`).
   - Triển khai đồng bộ cùng 1 đợt **`Article/CMS Management` (`ADM-07`) + `Public Blog` (`PUB-06`) + `Article Detail` (`PUB-07`)**.
   - Hoàn thiện `Feedback Management` (`ADM-10`), `Nutrition Rule Management` (`ADM-06`), `System Settings` (`ADM-13`) và `Notification Center` (`USR-14`).

---

## 5. Danh sách tài liệu cần cập nhật

> **Lưu ý theo `AGENTS.md`:** Giữ nguyên không chỉnh sửa 2 tài liệu đặc tả gốc là [docs/PLAN (1).md](../PLAN%20%281%29.md) và [docs/Danh_sach_30_bang_CSDL.md](../Danh_sach_30_bang_CSDL.md) để làm mốc đối chiếu lịch sử.

| Tài liệu | Hành động | Nội dung cần cập nhật / bổ sung |
| :--- | :--- | :--- |
| [docs/project/PRODUCT_FEATURES.md](PRODUCT_FEATURES.md) | **Đã tạo mới** | Master Feature Matrix, MVP Scope, Dependency Matrix và lộ trình 4 Wave cho 3 phân hệ. |
| `docs/project/ARCHITECTURE_3_PORTALS.md` *(đề xuất tạo mới)* | **Cần tạo sau khi duyệt** | Thiết kế chi tiết routing Next.js `(public)` / `(user)` / `(admin)`, auth middleware, phân tách `/api/v1/public/**` – `/api/v1/**` – `/api/v1/admin/**`. |
| [README.md](../../README.md) | **Cập nhật khi triển khai Wave 1** | Cập nhật sơ đồ URL 3 phân hệ (`/`, `/app/*`, `/admin/*`), cấu hình `OPENAI_BASE_URL` và hướng dẫn vận hành Admin. |
| [AGENTS.md](../../AGENTS.md) | **Cập nhật khi triển khai Wave 1** | Bổ sung bảng ánh xạ giao diện/package/test cho phân hệ Admin mới, `ChecklistController`, `RagRetriever` và các route mới. |
| [docs/Ke_hoach_TTCS_6_phase_va_User_Story.md](../Ke_hoach_TTCS_6_phase_va_User_Story.md) | **Chỉ đối chiếu / bổ sung phụ lục trạng thái** | Ghi nhận trạng thái nghiệm thu thực tế từng US01–US13 (tách rõ kết quả AI giả lập với số đo AI thật). |
| [docs/PHASE2.md](../PHASE2.md) & [docs/PHASE3.md](../PHASE3.md) | **Cập nhật khi có đo thực nghiệm thật** | Bổ sung kết quả đo độ lệch kcal 30 hồ sơ, Hybrid Search (`V26`) và benchmark tải p95. |
