# NutriPlan — Kiến trúc 3 phân hệ (Public · User · Admin)

> **Tài liệu liên quan:** [PRODUCT_FEATURES.md](PRODUCT_FEATURES.md) · [ROADMAP.md](ROADMAP.md) · [AGENTS.md](../../AGENTS.md)
>
> **Mục tiêu:** Định nghĩa khung kỹ thuật thống nhất để mở rộng NutriPlan từ cấu trúc 2 route (`/`, `/app`) thành **3 phân hệ độc lập** trên cùng một codebase Next.js + Spring Boot + PostgreSQL/pgvector, **không tách microservice và không phá các luồng đã kiểm chứng**.

---

## 1. Sơ đồ kiến trúc tổng thể

```mermaid
flowchart LR
    Browser["Trình duyệt"] --> Nginx["Nginx Gateway (:3000)"]

    Nginx -->|"/, /login, /register, /foods, /calculator, /blog/*"| Pub["Next.js (public)"]
    Nginx -->|"/app/*"| Usr["Next.js (user)"]
    Nginx -->|"/admin/*"| Adm["Next.js (admin)"]

    Nginx -->|"/api/v1/public/**"| Sec["Spring Security<br/>(JWT Cookie + Session DB + CSRF + Rate Limit)"]
    Nginx -->|"/api/v1/**"| Sec
    Nginx -->|"/api/v1/admin/**"| Sec

    Sec --> API["Spring Boot Modules<br/>auth · profile · fooddiary · foodlookup · mealplan · rag · admin"]
    API --> DB[("PostgreSQL 17<br/>pgvector + unaccent")]
    API --> Storage["Volume PDF riêng"]
    API --> AI["OpenAiEndpoint<br/>(OpenAI / Gemini)"]
```

---

## 2. Cây URL & Cấu trúc Frontend (Next.js App Router)

Sử dụng **Route Groups** trong `frontend/app/` để tách hoàn toàn layout, CSS và cơ chế bảo vệ route giữa 3 phân hệ:

```text
frontend/app/
├── layout.tsx                      # Root layout (fonts, metadata chung)
├── (public)/                       # Phân hệ 1: Public Website (Guest)
│   ├── layout.tsx                  # Header/Footer công khai (landing-chrome)
│   ├── page.tsx                    # / (Landing Page — giữ nguyên)
│   ├── login/page.tsx              # /login (tách từ auth-form.tsx)
│   ├── register/page.tsx           # /register (tách từ auth-form.tsx)
│   ├── privacy/page.tsx            # /privacy (Chính sách riêng tư & phạm vi AI)
│   ├── terms/page.tsx              # /terms (Điều khoản & miễn trừ y khoa)
│   ├── foods/page.tsx              # /foods (P1: Tra cứu thực phẩm công khai)
│   ├── calculator/page.tsx         # /calculator (P1: Tính thử BMI/BMR/TDEE)
│   └── blog/                       # (P2: Nutrition Blog + Article Detail)
│       ├── page.tsx                # /blog
│       └── [slug]/page.tsx         # /blog/[slug]
├── (user)/                         # Phân hệ 2: User Website (Authenticated)
│   └── app/
│       ├── layout.tsx              # User Sidebar + Auth Guard (chưa login -> /login)
│       ├── page.tsx                # Redirect -> /app/dashboard
│       ├── dashboard/page.tsx      # /app/dashboard (Tổng quan: dự kiến vs thực nạp)
│       ├── diary/page.tsx          # /app/diary (P0-M2: Food Diary thực tế)
│       ├── meals/page.tsx          # /app/meals (Lịch thực đơn 1/7 ngày & thủ công)
│       ├── catalog/page.tsx        # /app/catalog (Tra cứu thực phẩm)
│       ├── recipes/page.tsx        # /app/recipes (P1: Thư viện công thức)
│       ├── chat/page.tsx           # /app/chat (Chatbot Greenie)
│       ├── metrics/page.tsx        # /app/metrics (BMI & TDEE + biểu đồ chỉ số)
│       ├── reports/page.tsx        # /app/reports (P1/P2: Báo cáo dinh dưỡng)
│       ├── profile/page.tsx        # /app/profile (Hồ sơ dinh dưỡng)
│       └── settings/page.tsx       # /app/settings (Tài khoản, mật khẩu, nhắc checklist)
└── (admin)/                        # Phân hệ 3: Admin Website (ROLE_ADMIN)
    └── admin/
        ├── layout.tsx              # Admin Sidebar độc lập + Role Guard (chỉ ROLE_ADMIN)
        ├── page.tsx                # /admin (Admin Dashboard tổng quan)
        ├── users/page.tsx          # /admin/users (Quản lý tài khoản ACTIVE/LOCKED)
        ├── rag-documents/page.tsx  # /admin/rag-documents (chuyển từ rag-documents.tsx)
        ├── jobs/page.tsx           # /admin/jobs (P1: Giám sát tác vụ AI & PDF)
        ├── foods/page.tsx          # /admin/foods (P1: CRUD food_lookup)
        ├── ingredients/page.tsx    # /admin/ingredients (P1: CRUD nguyên liệu)
        ├── recipes/page.tsx        # /admin/recipes (P1: CRUD công thức)
        ├── audit-logs/page.tsx     # /admin/audit-logs (P1: Nhật ký quản trị)
        ├── articles/page.tsx       # /admin/articles (P2: CMS Blog)
        └── feedback/page.tsx       # /admin/feedback (P2: Phản hồi người dùng)
```

### Quy tắc điều hướng & bảo vệ route
- **Chưa đăng nhập** truy cập `/app/*` hoặc `/admin/*` → chuyển hướng về `/login`.
- **Tài khoản `USER`** truy cập `/admin/*` → từ chối và chuyển hướng về `/app/dashboard`.
- **Tài khoản `ADMIN`** có thể vào `/admin/*` (mặc định sau đăng nhập Admin đi thẳng tới `/admin`, và có nút chuyển nhanh nếu cần kiểm thử giao diện User).
- **Bảo mật vẫn do Backend quyết định tuyệt đối:** Guard ở Frontend chỉ phục vụ UX; mọi quyền truy cập dữ liệu đều bị khóa tại `SecurityConfig.java`.

---

## 3. Quy ước API & Bảo mật Backend (`SecurityConfig.java`)

Tất cả endpoint mới phải tuân theo đúng 3 vùng prefix và giữ nguyên nguyên tắc `.anyRequest().denyAll()`:

| Vùng API | Prefix | Quyền truy cập | Yêu cầu bảo mật bắt buộc |
| :--- | :--- | :--- | :--- |
| **Public API** | `/api/v1/public/**`, `/api/v1/auth/{csrf,login,register}`, `/api/v1/health` | `permitAll()` | Chỉ đọc hoặc tính toán stateless; không truy cập dữ liệu cá nhân; áp dụng rate limiting khi mở công khai (`PUB-04`, `PUB-05`). |
| **User API** | `/api/v1/me/**`, `/api/v1/meal-plans/**`, `/api/v1/meal-plan-jobs/**`, `/api/v1/conversations/**`, `/api/v1/food-lookup`, `/api/v1/recipes/**` | `.authenticated()` | JWT HttpOnly cookie + kiểm tra bảng `sessions` + CSRF + `X-Session-Context` cho mọi request ghi; mọi câu SQL lọc theo `account.id()`. |
| **Admin API** | `/api/v1/admin/**` | `.hasRole("ADMIN")` | Bắt buộc role `ADMIN`; mọi thao tác thay đổi dữ liệu (khóa user, kích hoạt/thu hồi PDF, sửa danh mục) phải ghi `audit_logs` (từ M4); tuyệt đối không trả hồ sơ/hội thoại riêng tư khi chưa có bản chụp chia sẻ hợp lệ. |

> **Lưu ý hạ tầng:** Khi triển khai production, tắt Swagger UI (`springdoc.api-docs.enabled=false`, `springdoc.swagger-ui.enabled=false`) và đặt `COOKIE_SECURE=true` kèm `JWT_SECRET` ≥ 32 byte ngẫu nhiên.

---

## 4. Quy ước tổ chức Backend & Database cho các module mở rộng

### Phân lớp Backend (`backend/src/main/java/vn/nutrition/`)
- Giữ mô hình chia package theo nghiệp vụ; khi mở rộng thêm các package mới:
  - `fooddiary/` (`FoodDiaryController`, `FoodDiaryService`) — cho `USR-05` (M2).
  - `reports/` (`ReportsController`, `ReportsService`) — cho `USR-11` (M5).
  - `admin/` (`AdminOverviewController`, `AdminUserController`, `AdminCatalogController`, `AdminJobController`, `AuditLogService`) — cho phân hệ Admin (M3–M4).
  - `cms/` (`AdminArticleController`, `PublicArticleController`, `ArticleService`) — cho Blog/CMS (M6).
- **Quy ước bắt buộc cho code mới:** Không viết câu lệnh SQL trực tiếp trong `*Controller.java`; Controller chỉ làm nhiệm vụ nhận/validate DTO, lấy `@AuthenticationPrincipal Account` và gọi sang `*Service`. (Các controller cũ như `DashboardController`, `ChecklistController` sẽ được tách dần ở M4).
- **Tái sử dụng lõi dùng chung:**
  - Công cụ tính công khai (`PUB-05`) phải gọi trực tiếp `NutritionCalculator.java`, không sao chép công thức sang Frontend.
  - Mọi lời gọi AI (OpenAI hoặc Gemini) tiếp tục đi qua `common/OpenAiEndpoint.java`.

### Quy ước Database & Flyway Migration
- **Không sửa các migration đã áp dụng (`V1`–`V27`).** Mọi thay đổi schema mới thêm tệp `V28__...`, `V29__...` trong `backend/src/main/resources/db/migration/`.
- **Không tạo bảng trùng lặp với schema hiện tại:**
  - `ADM-02` dùng trực tiếp `users` & `sessions`.
  - `ADM-03`, `ADM-04`, `ADM-05` dùng trực tiếp `food_lookup`, `data_sources`, `ingredients`, `nutrient_values`, `recipes`, `recipe_ingredients`.
  - `ADM-09` đọc trực tiếp từ `meal_plan_jobs`, `rag_documents`, `chat_messages` (chỉ cột vận hành).
- **Các bảng mới dự kiến theo từng Milestone:**
  - `V28__food_diary.sql` (M2): `food_diary_entries` (ghi nhận thực phẩm thực tế theo ngày/bữa, tách biệt hoàn toàn với `meal_plan_days`).
  - `V29__audit_logs.sql` (M4): `audit_logs` (nhật ký hành động quản trị).
  - `V30+` (M6): `articles`, `article_categories`, `chat_feedback`, `shared_context_snapshots`.

---

## 5. Ràng buộc kiểm thử cho mọi Milestone

Trước khi đánh dấu hoàn thành một Milestone trong [ROADMAP.md](ROADMAP.md), bắt buộc chạy đủ các kiểm tra tương ứng:
- **Backend:** `docker compose up -d db` → trong `backend/` chạy `.\mvnw.cmd verify` (có test cô lập 2 tài khoản và test phân quyền `USER` vs `ADMIN`).
- **Frontend:** trong `frontend/` chạy `npm run typecheck`, `npm run lint`, `npm run build` (và `npm run test:e2e` cho các luồng chính).
- **An toàn dữ liệu:** Không để lộ khóa API, thông tin đăng nhập, hồ sơ hoặc nội dung hội thoại vào log chung hay Git.
