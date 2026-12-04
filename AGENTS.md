# NutriPlan — hướng dẫn cho agent

NutriPlan là ứng dụng web tiếng Việt của nhóm 9 cho đồ án Thực tập cơ sở. Người dùng lập hồ sơ dinh dưỡng, xem chỉ số ước tính, nhận gợi ý bữa ăn cho một ngày và hỏi chatbot có dẫn nguồn đến từng trang PDF. Gợi ý thực đơn dựa trên kcal mục tiêu và danh mục món mẫu. Dị ứng, thực phẩm loại trừ và ngân sách nằm ngoài phạm vi kiểm tra của luồng này.

**Đọc hết [hướng dẫn chính của repo](docs/AGENTS.md) trước khi sửa code.** Tài liệu đó quy định phạm vi bàn giao, quy tắc nghiệp vụ, quyền truy cập và tiêu chí kiểm thử.

## Kiến trúc và vị trí mã nguồn

Ứng dụng có ba tầng. Khi chạy bằng Docker Compose, trình duyệt truy cập một địa chỉ duy nhất. Nginx chuyển yêu cầu giao diện tới Next.js và yêu cầu `/api/v1/*` tới một backend Spring Boot chia theo module. [Cấu hình Compose](docker-compose.yml) · [Cấu hình Nginx](infra/nginx.conf)

| Thành phần | Công nghệ và trách nhiệm | Bắt đầu tại |
| --- | --- | --- |
| Giao diện | Next.js 16 App Router, React 19, TypeScript, Tailwind CSS. Hiển thị biểu mẫu, chỉ số, thực đơn và hội thoại. | [Các trang](frontend/app) · [Mã dùng chung](frontend/lib) |
| API và nghiệp vụ | Java 21, Spring Boot 3.5, Spring Security, JDBC. Backend xác định người dùng qua phiên phía server, kiểm tra quyền sở hữu và thực hiện phép tính dinh dưỡng. | [Các package Java](backend/src/main/java/vn/nutrition) |
| Dữ liệu | PostgreSQL lưu dữ liệu nghiệp vụ và trạng thái tác vụ. pgvector lưu embedding để tìm đoạn tài liệu liên quan. PDF gốc nằm trong kho tệp riêng của backend. Mọi thay đổi schema đi qua Flyway. | [Migration](backend/src/main/resources/db/migration) |
| Tích hợp AI | Backend gọi OpenAI qua Spring AI. Model và khóa API lấy từ biến môi trường phía server. | [Module thực đơn](backend/src/main/java/vn/nutrition/mealplan) · [Module RAG](backend/src/main/java/vn/nutrition/rag) |

## Theo dấu một yêu cầu

- **Hồ sơ và chỉ số.** Bắt đầu ở package `auth` cho tài khoản và phiên, `profile` cho phiên bản hồ sơ, `calculation` cho công thức. Khi lưu hồ sơ của người từ 18 tuổi, backend tính và lưu chỉ số theo phiên bản quy tắc đang dùng.
- **Gợi ý một ngày.** Module `mealplan` tạo tác vụ và trả `202` cùng `jobId`. Worker chạy trong backend, yêu cầu AI chọn món và khẩu phần theo JSON Schema. Backend kiểm tra kết quả, tính kcal từ dữ liệu món rồi lưu gợi ý.
- **Chatbot có dẫn nguồn.** Module `rag` xử lý PDF theo trang và lưu embedding của từng đoạn. Khi có câu hỏi, backend tìm đoạn liên quan từ tài liệu đang hoạt động, gửi ngữ cảnh cho model rồi đối chiếu mã trích dẫn trước khi trả câu trả lời và số trang.

## Chạy và kiểm tra

Ở thư mục gốc, tạo `.env` từ `.env.example` nếu chưa có, rồi chạy `docker compose up -d --build`. Mở `http://localhost:3000`. Hướng dẫn chạy riêng từng tầng, cấu hình OpenAI và chạy test nằm trong [README](README.md).

- **Backend** cần PostgreSQL thật để chạy test tích hợp. Chạy `docker compose up -d db` từ gốc, sau đó chạy `.\mvnw.cmd verify` trong `backend/` trên Windows. Test tự động dùng AI giả lập.
- **Frontend** dùng `npm ci` trong `frontend/` để cài phụ thuộc. Kiểm tra bằng `npm run typecheck`, `npm run lint` và `npm run build`. Chạy `npm run test:e2e` với Playwright khi ứng dụng demo đang hoạt động.

## Phạm vi và trạng thái triển khai

Tra lịch và tiêu chí từng user story trong [kế hoạch 6 phase hiện hành](docs/Ke_hoach_TTCS_6_phase_va_User_Story.md). Tra quyết định triển khai theo luồng trong [Phase 1 — tài khoản, hồ sơ và chỉ số](docs/PHASE1.md), [Phase 2 — gợi ý thực đơn](docs/PHASE2.md) và [Phase 3 — chatbot RAG](docs/PHASE3.md). Khi báo cáo một chức năng đã đạt, đối chiếu với kết quả chạy kiểm thử thực tế.

Giữ nguyên ba tài liệu gốc khi cập nhật tiến độ. [Đặc tả](docs/PLAN%20%281%29.md), [thiết kế 30 bảng](docs/Danh_sach_30_bang_CSDL.md) và bản Word gốc `docs/Ke_hoach_TTCS_6_phase_va_User_Story.docx` (chưa có trong bản checkout này) mô tả thiết kế và lịch dự kiến. Dùng migration để xác định schema đã triển khai và bằng chứng kiểm thử để xác nhận trạng thái từng phase.
