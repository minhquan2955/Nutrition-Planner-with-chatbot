# NutriPlan — Nutrition Planner with Chatbot

Đồ án nhóm 9 về tư vấn dinh dưỡng cá nhân hóa. Phase 1 cung cấp **tài khoản, hồ sơ và chỉ số**. Phase 2 bổ sung **danh mục món mẫu và gợi ý thực đơn một ngày**. Phase 3 bổ sung **Chatbot có trích dẫn từ bộ PDF đã duyệt và nạp sẵn**.

Demo và nghiệm thu tập trung vào luồng người dùng theo [phạm vi bàn giao](docs/AGENTS.md#5-lịch-và-mức-ưu-tiên). Các chức năng Admin hiện có phục vụ chuẩn bị kho RAG và bảo trì.

## Chạy bằng Docker (khuyến nghị)

Cần Docker Desktop đang chạy, dùng Linux containers. Tại thư mục gốc:

```powershell
Copy-Item .env.example .env
docker compose up -d --build
```

Mở **http://localhost:3000**. API cùng origin qua Nginx. Lần build đầu cần tải image/dependency; chờ `http://localhost:3000/api/v1/health` trả `{"status":"UP"}`. Nếu cổng bị chiếm, đổi `APP_PORT` / `DB_PORT` trong `.env`.

Khi `DEMO_ENABLED=true`, backend tạo tài khoản mẫu nếu chưa có:

| Vai trò | Email | Mật khẩu mẫu trong `.env.example` |
|---|---|---|
| USER | user@example.test | DemoUser123! |
| ADMIN | admin@example.test | DemoAdmin123! |

Đổi mật khẩu mẫu trong `.env` trước khi chạy lần đầu. Khi đổi biến môi trường sau khi tài khoản đã tồn tại, mật khẩu DB không bị ghi đè. Tài khoản mới đăng ký có role USER. Dùng tài khoản USER để demo và tài khoản ADMIN khi cần chuẩn bị kho RAG.

`docker compose stop` dừng ứng dụng và giữ dữ liệu. **Không dùng `down -v` nếu muốn giữ database.** Khi chạy qua HTTPS, đặt `COOKIE_SECURE=true`, cấu hình reverse proxy TLS và đặt `JWT_SECRET` thành khóa ngẫu nhiên ít nhất 32 byte mã hóa Base64 (ví dụ tạo bằng `openssl rand -base64 32`). Dùng cùng một khóa giữa các lần khởi động và các bản sao backend. Khi chạy dev qua HTTP và bỏ trống `JWT_SECRET`, backend tạo khóa tạm mỗi lần khởi động. Cookie từ phiên bản trước khi chuyển sang JWT cần đăng nhập lại.

## Chạy để phát triển

Java 21, Node.js 24 và Docker. Maven Wrapper có sẵn, không cần Maven toàn cục.

```powershell
docker compose up -d db
# Terminal 1
cd backend
./mvnw.cmd spring-boot:run
# Terminal 2 (từ root)
cd frontend
npm ci
npm run dev
```

Frontend: http://localhost:3000; backend: http://localhost:8080. Next.js proxy `/api/*` tới backend (biến `API_ORIGIN`, mặc định localhost:8080). Không chạy gateway Docker trên cùng cổng với `npm run dev`. `.env` ở root được Compose đọc; khi chạy Maven trực tiếp, export các biến môi trường cần dùng. Mặc định dev dùng DB `nutrition`, user `nutrition`, password `local-development-only`, cổng 5433; tài khoản demo tắt, có thể đăng ký qua UI.

Trên Linux/macOS: dùng `./mvnw` thay cho `./mvnw.cmd` (`chmod +x backend/mvnw` nếu cần).

## Tạo gợi ý thực đơn

Đặt `OPENAI_API_KEY` và `OPENAI_MODEL` ở backend. Chọn model chat hỗ trợ Structured Outputs ở chế độ JSON Schema. Với Docker, lưu các biến trong `.env` rồi áp dụng bằng `docker compose up -d --build`. Khi chạy backend trực tiếp, đặt hai biến môi trường trước khi khởi động.

Đăng nhập, lưu hồ sơ người trưởng thành và mở **Thực đơn → Tạo gợi ý**. Màn hình hiển thị kcal mục tiêu cạnh tổng kcal ước tính và các món theo ba bữa. Có thể xem lại gợi ý gần nhất và mở danh mục để đối chiếu định lượng, trạng thái nguyên liệu và nguồn kcal. Xem [dữ liệu và kiểm thử Phase 2](docs/PHASE2.md).

## Chatbot RAG

Backend dùng thêm `OPENAI_EMBEDDING_MODEL`, mặc định `text-embedding-3-small` với 1.536 chiều. Chuẩn bị bộ PDF trước buổi demo bằng cách khôi phục database và kho PDF tương ứng hoặc nạp bộ nguồn mẫu theo [hướng dẫn Phase 3](docs/PHASE3.md#chuẩn-bị-kho-trước-demo). Sau đó, dùng tài khoản USER hỏi trong **Chatbot** và mở đúng trang PDF từ trích dẫn.

## Kiểm thử

```powershell
docker compose up -d db
cd backend
./mvnw.cmd verify
# Từ frontend
npm run typecheck
npm run lint
npm run build
# App phải đang chạy trước khi chạy Playwright
npx playwright install chromium
npm run test:e2e
```

Backend test dùng PostgreSQL thật trong các schema riêng có hậu tố `_test` và có thể xóa dữ liệu trong các schema đó trước từng ca. Cổng mặc định là 5433. Đặt `TEST_DB_PORT` nếu dùng container kiểm thử ở cổng khác. Test tự động dùng phản hồi AI giả lập.

Playwright đăng ký tài khoản `*@example.com` giả, kiểm tra lưu/tải lại hồ sơ, đổi mật khẩu, đăng xuất, phiên cũ và bố cục ở 360/768/1440. Test trình duyệt tạo dữ liệu trên database app đang chạy; chỉ chạy với môi trường demo. Đổi URL bằng `$env:E2E_BASE_URL='http://localhost:3001'`. Ảnh và trace ở `frontend/test-results`, báo cáo HTML ở `frontend/playwright-report`.

Kiểm tra dữ liệu mẫu (Python + `pypdf`): `python scripts/verify-fixtures.py`.

## API

OpenAPI JSON: `/api/v1/openapi`; Swagger UI: `/api/v1/docs` trên gateway Docker, hoặc http://localhost:8080/api/v1/docs khi dev.

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | /api/v1/health | Kiểm tra kết nối DB |
| GET | /api/v1/auth/csrf | Lấy token + tên header CSRF |
| POST | /api/v1/auth/register | Đăng ký email/mật khẩu/tên |
| POST | /api/v1/auth/login | Đăng nhập, phát JWT trong cookie HttpOnly |
| GET | /api/v1/auth/me | Tài khoản hiện tại và sessionContext |
| POST | /api/v1/auth/logout | Thu hồi phiên hiện tại |
| POST | /api/v1/auth/change-password | Đổi mật khẩu, thu hồi mọi phiên |
| GET / PUT | /api/v1/me/profile | Đọc/lưu hồ sơ của người đăng nhập |
| DELETE | /api/v1/me/profile?expectedVersion={version} | Bỏ hồ sơ hiện tại, giữ lịch sử trong DB |
| GET | /api/v1/me/metrics | Snapshot chỉ số cùng phiên bản quy tắc |
| GET | /api/v1/ingredients | Đọc danh mục định danh nguyên liệu mẫu |
| GET | /api/v1/food-lookup | Tra cứu năng lượng, đạm, béo và carbohydrate của thực phẩm trên 100 g phần ăn được |

Mọi POST/PUT cần header CSRF từ `/auth/csrf`. Các thao tác đã xác thực cần thêm **`X-Session-Context`** từ `/auth/login` hoặc `/auth/me` để ngăn tab cũ ghi dữ liệu vào tài khoản vừa đổi. Backend xác định người dùng từ JWT trong cookie `NUTRITION_SESSION`. Mỗi request kiểm tra chữ ký HS256, thời hạn 8 giờ, hash SHA-256 của JWT trong PostgreSQL và trạng thái `ACTIVE` của tài khoản. Đăng xuất thu hồi JWT hiện tại, còn đổi mật khẩu thu hồi toàn bộ JWT của tài khoản.

Hồ sơ cơ bản gồm ngày sinh, nhóm hệ số công thức, chiều cao, cân nặng, mức vận động và mục tiêu. Người dùng có thể tạo, xem, sửa và xóa hồ sơ hiện tại. Khi lưu, gửi `expectedVersion` (0 nếu chưa có hồ sơ hiện tại). Khi sửa hoặc xóa gặp xung đột phiên bản, API trả 409 và giao diện cho tải lại. Backend lưu một phiên bản mới khi cập nhật và giữ lịch sử. Người từ 18 tuổi nhận chỉ số ước tính theo tuổi tại lần lưu.

Trong **Tra cứu**, người dùng có thể gõ tên thực phẩm có dấu hoặc không dấu. Mỗi mục dùng đơn vị trên 100 g phần ăn được và ghi trạng thái chế biến nếu xác định được. Flyway nạp 50 thực phẩm ban đầu và lưu nguồn nội bộ trong `food_lookup`. Danh mục công thức của luồng gợi ý thực đơn dùng dữ liệu riêng.

## Sao lưu và khôi phục thử

Ví dụ PowerShell, mặc định user/database `nutrition`; sửa tên tương ứng nếu đổi `.env`:

```powershell
New-Item -ItemType Directory -Force backups
docker compose stop backend
docker compose exec -T db pg_dump -U nutrition -d nutrition --exclude-schema='*_test' -Fc -f /tmp/nutrition.dump
docker compose cp db:/tmp/nutrition.dump ./backups/nutrition.dump
docker compose cp backend:/app/storage/rag ./backups/rag
docker compose start backend
# Khôi phục vào database MỚI, không ghi đè database đang dùng
docker compose exec -T db createdb -U nutrition nutrition_restore_check
docker compose exec -T db pg_restore -U nutrition -d nutrition_restore_check --no-owner /tmp/nutrition.dump
docker compose exec -T db psql -U nutrition -d nutrition_restore_check -c 'SELECT count(*) FROM users;'
```

Nếu khôi phục từ file đã lưu trên máy: `docker compose cp ./backups/nutrition.dump db:/tmp/nutrition.dump` trước bước restore. Dùng một tên database mới nếu `nutrition_restore_check` đã tồn tại. File backup chứa dữ liệu tài khoản, không commit. Khôi phục ứng dụng thật cần cấu hình `DATABASE_URL`/`POSTGRES_DB` trỏ tới DB đã kiểm tra.

Để kiểm tra khôi phục PDF, dùng kho tệp mới cùng database khôi phục. Sao chép nội dung `backups/rag` vào kho đó, đặt `RAG_STORAGE` cho backend chạy trực tiếp hoặc gắn kho đã khôi phục tại `/app/storage/rag` trong Compose. So khớp SHA-256 của bản gốc với metadata rồi kiểm tra mở PDF từ tài liệu và hội thoại mẫu.

## Cấu trúc và tài liệu

- `backend/`: Spring Boot 3.5, Java 21, Spring Security, JDBC, Flyway.
- `frontend/`: Next.js 16, TypeScript, Tailwind CSS; UI tiếng Việt.
- `infra/nginx.conf`: cùng origin cho frontend và API.
- `docs/AGENTS.md`: nguyên tắc toàn dự án.
- [Kế hoạch 6 phase](docs/Ke_hoach_TTCS_6_phase_va_User_Story.md) ghi lịch tích hợp Spring AI và tiêu chí nghiệm thu.
- `docs/PHASE1.md`: quyết định, sơ đồ, truy vết và giới hạn.
- [Phase 2](docs/PHASE2.md) ghi nguồn món mẫu, API và phạm vi kiểm thử.
- `docs/fixtures/`: 3 món mẫu có nguồn + PDF và câu hỏi/trang.
- `docs/TEST_RESULTS.md`: bằng chứng từ lần chạy thực tế.

### Kiến trúc AI dự kiến cho Phase 2–3

```mermaid
flowchart LR
    UI[Next.js] -->|API qua Nginx| APP
    subgraph BE[Backend Spring Boot]
        APP[Module thực đơn và Chatbot RAG] --> AI[Adapter OpenAI dùng Spring AI]
    end
    AI -->|Sinh nội dung và embedding| OPENAI[OpenAI]
    APP -->|JDBC| DB[(PostgreSQL và pgvector)]
```

Phase 2 dùng Spring AI để gợi ý bữa ăn tham khảo cho một ngày theo kcal mục tiêu và mục tiêu dinh dưỡng trong hồ sơ cơ bản. Backend kiểm tra đầu ra và hiển thị tổng kcal ước tính cạnh mục tiêu. Gợi ý không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.

Backend truy xuất đoạn từ PDF đã duyệt và xác minh mã đoạn trước khi hiển thị trích dẫn. Người dùng có thể trao đổi về dị ứng, thói quen ăn uống và tình trạng cá nhân trong hội thoại. Phase 4 dự kiến bổ sung danh sách gợi ý đã lưu và hỏi Chatbot về một gợi ý.

Khi để trống biến OpenAI, vẫn có thể dùng hồ sơ, chỉ số và danh mục mẫu. Gợi ý thực đơn mới chỉ khả dụng khi backend đã cấu hình model và khóa API.
