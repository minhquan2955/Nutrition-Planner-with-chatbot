# NutriPlan

NutriPlan là ứng dụng web tiếng Việt do nhóm 9 xây dựng cho đồ án Thực tập cơ sở. Người dùng có thể quản lý hồ sơ dinh dưỡng, xem chỉ số ước tính, nhận gợi ý thực đơn theo mục tiêu năng lượng và hỏi chatbot có trích dẫn đến trang PDF.

## Chức năng

- **Tổng quan và nhật ký.** Trong `/app`, chọn cân nặng, lượng nước uống, năng lượng nạp vào, thời gian ngủ hoặc số bước. Nhập một giá trị mỗi ngày, sửa bằng cách chọn ngày hoặc điểm trên biểu đồ. Trang nhắc khi chưa ghi chỉ số đang chọn hôm nay theo giờ Việt Nam. Biểu đồ dùng dữ liệu tự nhập trong 7, 14 hoặc 28 ngày. Ghi cân nặng hôm nay cũng cập nhật hồ sơ và tính lại chỉ số khi cân nặng thay đổi. Ghi bù ngày trước chỉ thay đổi nhật ký.
- **Checklist hôm nay.** Chọn danh sách trong **Quản lý checklist** và đánh dấu từng việc. Mỗi checklist có chuỗi riêng và hiển thị lời chúc mừng khi hoàn thành hôm nay. Sửa danh sách sẽ bắt đầu lại chuỗi của checklist đó. Chuông và mục **Tài khoản → Nhắc checklist** cho phép đổi giờ nhắc hoặc tắt nhắc. Giờ mặc định là 20:00 theo giờ Việt Nam. Thông báo cần quyền của trình duyệt và một tab NutriPlan đang đăng nhập.
- **Hồ sơ và chỉ số dinh dưỡng.** Lưu hồ sơ và tính BMI, nhu cầu năng lượng ước tính cùng mục tiêu kcal cho người từ 18 tuổi. Backend lưu phiên bản hồ sơ và quy tắc tính để truy vết kết quả.
- **Tra cứu thực phẩm.** Tìm tên thực phẩm bằng tiếng Việt có dấu hoặc không dấu. Kết quả hiển thị năng lượng, đạm, béo và carbohydrate trên 100 g phần ăn được, kèm trạng thái chế biến nếu có.
- **Gợi ý thực đơn.** Tạo thực đơn 1 hoặc 7 ngày theo hồ sơ. Mỗi ngày có ba bữa, khẩu phần và tổng kcal ước tính để so sánh với mục tiêu. Gợi ý mang tính tham khảo và chưa kiểm tra dị ứng, thực phẩm loại trừ hay ngân sách.
- **Chatbot dinh dưỡng.** Hỏi bằng tiếng Việt và mở trang PDF được trích dẫn. Chatbot báo thiếu căn cứ khi tài liệu hiện có chưa đủ để trả lời. Người dùng cũng có thể yêu cầu tạo thực đơn trong hội thoại.

## Kiến trúc

```mermaid
flowchart LR
    Browser[Trình duyệt] --> Gateway[Nginx]
    Gateway --> Frontend[Next.js]
    Gateway --> Backend[Spring Boot]
    Backend --> Database[(PostgreSQL và pgvector)]
    Backend --> Storage[Kho PDF riêng]
    Backend --> AI[OpenAI qua Spring AI]
```

| Thành phần | Công nghệ và trách nhiệm |
| --- | --- |
| `frontend/` | Next.js 16, React 19, TypeScript và Tailwind CSS. Hiển thị hồ sơ, chỉ số, thực đơn và hội thoại. |
| `backend/` | Java 21, Spring Boot 3.5, Spring Security và JDBC. Xác thực bằng JWT trong cookie HttpOnly kết hợp kiểm tra phiên phía máy chủ, kiểm tra quyền sở hữu và xử lý nghiệp vụ. |
| Dữ liệu | PostgreSQL 17 lưu hồ sơ, chỉ số, tác vụ và hội thoại. pgvector lưu embedding của các đoạn PDF. Flyway quản lý thay đổi schema. |
| Tích hợp AI | Spring AI gọi OpenAI từ backend để tạo embedding, sinh câu trả lời và đề xuất món. Cấu hình model và khóa dùng biến môi trường phía server. |
| Hạ tầng | Docker Compose chạy các dịch vụ. Nginx cung cấp một địa chỉ truy cập từ trình duyệt. Kho PDF và dữ liệu PostgreSQL dùng các volume riêng. |

**Thực đơn.** Backend lưu yêu cầu thành tác vụ và xử lý bất đồng bộ. Model đề xuất món và khẩu phần theo JSON Schema. Backend kiểm tra đầu ra, tính lại kcal từ dữ liệu danh mục rồi lưu thực đơn.

**Chatbot RAG.** Backend chia PDF đã duyệt thành các đoạn theo trang và lập chỉ mục bằng embedding. Khi nhận câu hỏi, backend tìm theo câu gốc và các bản viết lại song ngữ, rồi gộp kết quả bằng Reciprocal Rank Fusion (RRF). Backend đối chiếu mã trích dẫn với các đoạn đã truy xuất trước khi hiển thị câu trả lời.

### Đánh giá retrieval

Trên bộ kiểm thử offline gồm **50 câu tiếng Việt có gán nhãn đoạn bằng chứng** từ hai PDF mẫu, truy vấn song ngữ nâng Evidence Hit@5 từ **50% (25/50) lên 94% (47/50)**. Đây là tỷ lệ câu có ít nhất một đoạn đúng trong năm kết quả đầu. Cấu hình gộp bằng RRF cũng đạt 94% trên bộ câu này. [Bộ câu hỏi](docs/fixtures/rag-evidence-50.tsv) · [Kết quả từng câu](docs/fixtures/rag-evidence-50-results.json)

## Chạy bằng Docker

Cần Docker Desktop ở chế độ Linux containers. Từ thư mục gốc, tạo `.env` từ mẫu nếu chưa có, rồi khởi động ứng dụng.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --build
docker compose ps
```

Mở **http://localhost:3000** để xem trang giới thiệu. Chọn **Bắt đầu với NutriPlan** để đến màn hình đăng nhập và đăng ký tại `/app`. Nếu cổng đã được dùng, đổi `APP_PORT` hoặc `DB_PORT` trong `.env` theo dịch vụ cần đổi. Dùng `docker compose stop` để dừng và giữ dữ liệu.

Muốn dùng thực đơn và chatbot, điền `OPENAI_API_KEY` và `OPENAI_MODEL` trong `.env`. Model chat cần hỗ trợ đầu ra có cấu trúc bằng JSON Schema. `OPENAI_EMBEDDING_MODEL` mặc định là `text-embedding-3-small`. Chatbot cần kho PDF đã được quản trị viên nạp, kiểm tra và kích hoạt. Hồ sơ, chỉ số và tra cứu vẫn dùng được khi chưa cấu hình OpenAI.

Chế độ tài khoản mẫu dùng `DEMO_ENABLED` cùng các biến mật khẩu trong [.env.example](.env.example). Khi triển khai qua HTTPS, đặt `COOKIE_SECURE=true` và cấu hình `JWT_SECRET` bằng một khóa ngẫu nhiên ổn định, có ít nhất 32 byte trước khi mã hóa Base64.

## Phát triển và kiểm thử

Cần Java 21, Node.js 24 và Docker. Khởi động PostgreSQL từ thư mục gốc. Khi chạy backend trực tiếp, truyền các biến môi trường cần thiết cho tiến trình Maven.

```powershell
docker compose up -d db
```

Khởi động backend từ thư mục `backend/`.

```powershell
.\mvnw.cmd spring-boot:run
```

Mở terminal khác và chạy frontend từ thư mục `frontend/`.

```powershell
npm ci
npm run dev
```

Mở ứng dụng tại **http://localhost:3000**. Dừng gateway Docker trước nếu gateway đang giữ cổng này. Trên Linux và macOS, dùng `./mvnw` thay cho `.\mvnw.cmd`.

- **Backend.** Chạy `.\mvnw.cmd verify` trong `backend/`. Bộ test dùng PostgreSQL thật trong các schema riêng và phản hồi AI giả lập. Cổng mặc định là `5433`, có thể đổi qua `TEST_DB_PORT`.
- **Frontend.** Chạy `npm run typecheck`, `npm run lint` và `npm run build` trong `frontend/`. Dùng `npx playwright install chromium` rồi chạy `npm run test:e2e` khi ứng dụng demo đang hoạt động. Playwright tạo dữ liệu kiểm thử trên môi trường đang chạy. Có thể đặt `E2E_BASE_URL` để chọn địa chỉ demo.
- **Dữ liệu mẫu.** Chạy `python scripts/verify-fixtures.py` từ thư mục gốc với thư viện `pypdf`.

## Sao lưu và khôi phục

Sao lưu PostgreSQL và kho PDF cùng thời điểm vì trích dẫn lưu trong cơ sở dữ liệu tham chiếu đến tệp gốc. Ví dụ dưới đây dùng tên database và người dùng mặc định `nutrition`.

```powershell
New-Item -ItemType Directory -Force backups
docker compose stop backend
docker compose exec -T db pg_dump -U nutrition -d nutrition --exclude-schema='*_test' -Fc -f /tmp/nutrition.dump
docker compose cp db:/tmp/nutrition.dump ./backups/nutrition.dump
docker compose cp backend:/app/storage/rag ./backups/rag
docker compose start backend
```

Để khôi phục thử, dùng tên database mới và bản sao kho PDF tương ứng.

```powershell
docker compose cp ./backups/nutrition.dump db:/tmp/nutrition.dump
docker compose exec -T db createdb -U nutrition nutrition_restore_check
docker compose exec -T db pg_restore -U nutrition -d nutrition_restore_check --no-owner /tmp/nutrition.dump
```

Trỏ môi trường kiểm tra vào database và kho PDF đã khôi phục. Đối chiếu checksum của tệp và mở lại trích dẫn từ một hội thoại mẫu. Giữ bản sao lưu ngoài Git vì có thể chứa dữ liệu tài khoản.
