# NutriPlan

NutriPlan là ứng dụng web tiếng Việt do nhóm 9 xây dựng cho đồ án Thực tập cơ sở và mở rộng hoàn thiện trên nhánh `v2`. Người dùng có thể quản lý hồ sơ dinh dưỡng, đặt cân nặng mục tiêu, theo dõi thực nạp thực tế, nhận gợi ý thực đơn 1–7 ngày, tự động gom danh sách đi chợ, xem báo cáo 1/7/30 ngày và hỏi trợ lý AI Greenie có trích dẫn tên tài liệu.

> **Tài liệu nhanh cho thầy cô, thành viên nhóm & AI:**
> - [Nhiệm vụ & Tổng quan hệ thống (kiến trúc, API, Migration)](docs/expansion/SYSTEM_OVERVIEW.md)
> - [Hướng dẫn sử dụng & vận hành (Khách, User, Admin, cấu hình OpenAI/Gemini)](docs/expansion/USER_GUIDE.md)
> - [Lộ trình & Tổng kết nghiệm thu `v2`](docs/expansion/ROADMAP.md)
> - [Hướng dẫn làm việc trong repo cho Agent/AI](AGENTS.md)

## Chức năng

- **Tổng quan, Product Tour & Theo dõi sức khỏe.** Trong `/app`, mặc định luôn mở đúng **ngày hôm nay** (`Asia/Ho_Chi_Minh`), tích hợp nút **`Hướng dẫn`** (Product Tour Spotlight 6 bước cho người mới) và đồng bộ lịch sử trình duyệt `?tab=` (hỗ trợ nút Trở về/Tiến tới & F5). Chọn ngày trên biểu đồ tuần để xem thực nạp, mở nhật ký và xem thực đơn cùng ngày. Tra cứu thực phẩm nằm trong menu chính. Phân biệt **Thực nạp trong ngày** (từ Nhật ký ăn uống + biểu đồ tuần T2–CN cố định) với **Thực đơn dự kiến** (trình chiếu ảnh thật luân phiên từng món). Thẻ **Theo dõi sức khỏe** gồm 2 tab trực tiếp (**Cân nặng** kèm tiến độ cân nặng mục tiêu và **Lượng nước uống** kèm nút cộng nhanh `+250 ml`/`+500 ml`) với 3 nút chọn nhanh ngày (`Ngày trước`, `Hôm nay`, `Ngày sau`). Ghi cân nặng hôm nay cũng cập nhật hồ sơ và tính lại chỉ số; ghi bù ngày trước chỉ đổi nhật ký.
- **Nhật ký ăn uống thực tế (Food Diary).** Ghi món đã tiêu thụ theo 4 bữa (Sáng, Trưa, Tối, Phụ) từ danh mục thực phẩm có ảnh thật, tính chính xác kcal và Protein/Carb/Fat theo gam thực tế, sửa/xóa bản ghi hoặc **Ghi nhanh từ thực đơn đã lưu** (bấm lại sẽ đồng bộ thay thế riêng phần từ thực đơn, không nhân đôi và giữ nguyên món tự thêm).
- **Danh sách đi chợ tự động.** Tự động gom và cộng dồn khối lượng nguyên liệu (`g` / `kg`) từ thực đơn đã lưu theo **1 ngày** (mặc định từ hôm nay), **2 ngày**, **3 ngày** hoặc **7 ngày**, hiển thị chi tiết phân bổ từng ngày/bữa/món (gam), có đánh dấu đã mua, thanh tiến độ, bộ lọc và nút **Sao chép danh sách**.
- **Báo cáo dinh dưỡng.** Tổng hợp dữ liệu ăn uống thực tế theo **1 ngày / 7 ngày / 30 ngày**: trung bình kcal thực nạp vs mục tiêu, mức độ tuân thủ mục tiêu (±10%), tỷ lệ % năng lượng Protein–Carb–Fat, tiến độ cân nặng mục tiêu và lượng nước uống.
- **Checklist hôm nay.** Chọn danh sách trong **Quản lý checklist** và đánh dấu từng việc. Mỗi checklist có chuỗi riêng và hiển thị lời chúc mừng khi hoàn thành hôm nay. Sửa danh sách sẽ bắt đầu lại chuỗi của checklist đó. Chuông và mục **Tài khoản → Nhắc checklist** cho phép đổi giờ nhắc hoặc tắt nhắc (mặc định 20:00 giờ Việt Nam).
- **Chỉ số, Hồ sơ dinh dưỡng & Tài khoản.** Mục **Chỉ số** (`/app?tab=metrics`) là nơi duy nhất nhập/sửa thông số cơ thể và tính BMI, BMR/REE, TDEE, mục tiêu kcal, phân bổ Macro cho người từ 18 tuổi; bắt buộc nhập **Cân nặng mục tiêu (kg)** theo mục tiêu (`Giảm cân`, `Tăng cân`, `Tăng cơ`; tự khớp cân hiện tại khi `Duy trì cân nặng`), hiển thị ước tính số tuần đạt mục tiêu (`1 kg ≈ 7.700 kcal`) và cảnh báo an toàn nếu BMI mục tiêu `< 18,5`. Bấm vào ảnh đại diện/tên góc trên phải mở thẳng mục **Tài khoản** (`/app?tab=account`) để tải lên/đổi/xóa **ảnh đại diện** (PNG/JPG/WebP ≤ 5 MB), cập nhật tên hiển thị/ngày sinh, đổi mật khẩu, cài giờ nhắc checklist và xem tóm tắt chỉ số hiện tại.
- **Trang chủ & Công cụ công khai.** Trang chủ `/` giới thiệu 6 tính năng qua 3 khung trượt ảnh giao diện Glassmorphism + bộ icon `lucide-react` đồng bộ. Khách chưa đăng nhập có thể dùng trực tiếp `/foods` để tìm trong **207 thực phẩm và món Việt** theo tên có dấu hoặc không dấu, hoặc dùng `/calculator` để tính nhanh BMI/BMR/TDEE và lộ trình cân nặng mục tiêu. Migration `V37` bổ sung 20 món như *Bún nem*, *Cháo lòng*, *Nem lụi* và *Chè bưởi* từ Bảng thành phần thực phẩm Việt Nam (2017).
- **Gợi ý thực đơn.** Tạo thực đơn 1 hoặc 7 ngày theo hồ sơ hoặc tự lập/chỉnh sửa thủ công (chỉnh trực tiếp từ hộp thoại *So sánh → Chỉnh gợi ý mới* và lưu sẽ tự hoàn tất trạng thái *Cần xem lại*). Mỗi ngày có ba bữa, khẩu phần và tổng kcal ước tính để so sánh với mục tiêu. Gợi ý mang tính tham khảo và chưa kiểm tra dị ứng, thực phẩm loại trừ hay ngân sách.
- **Chatbot dinh dưỡng (Greenie).** Hỏi bằng tiếng Việt và xem tên tài liệu được trích dẫn; hội thoại tự động đặt tiêu đề theo câu hỏi đầu tiên ở cột **Chủ đề gần đây**. Chatbot báo thiếu căn cứ khi tài liệu hiện có chưa đủ để trả lời. Người dùng cũng có thể yêu cầu tạo thực đơn trong hội thoại (thực đơn 1 ngày yêu cầu bấm **Chấp nhận** / **Từ chối** trước khi lưu vào lịch; thực đơn 7 ngày tự lưu ngày trống và giữ bản so sánh cho ngày đã có thực đơn, kèm nút **Mở lịch Thực đơn →**).
- **Quản trị hệ thống (ROLE_ADMIN).** Thống kê tổng quan vận hành, quản lý tài khoản (`ACTIVE`/`LOCKED` kèm thu hồi phiên tức thì), thêm/sửa/xóa thực phẩm trong `food_lookup` và quản lý kho tài liệu PDF RAG. Quản trị viên không truy cập hồ sơ sức khỏe hay hội thoại cá nhân của người dùng.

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
| `frontend/` | Next.js 16, React 19, TypeScript và Tailwind CSS. Giao diện dùng Be Vietnam Pro và tiêu đề lớn trang chủ dùng Lora. Cả hai font được đóng gói cùng ứng dụng. |
| `backend/` | Java 21, Spring Boot 3.5, Spring Security và JDBC. Xác thực bằng JWT trong cookie HttpOnly kết hợp kiểm tra phiên phía máy chủ, kiểm tra quyền sở hữu và xử lý nghiệp vụ. |
| Dữ liệu | PostgreSQL 17 lưu hồ sơ, chỉ số, tác vụ và hội thoại. pgvector lưu embedding của các đoạn PDF. Flyway quản lý thay đổi schema. |
| Tích hợp AI | Spring AI gọi OpenAI từ backend để tạo embedding, sinh câu trả lời và đề xuất món. Cấu hình model và khóa dùng biến môi trường phía server. |
| Hạ tầng | Docker Compose chạy các dịch vụ. Nginx cung cấp một địa chỉ truy cập từ trình duyệt. Kho PDF và dữ liệu PostgreSQL dùng các volume riêng. |

**Thực đơn.** Backend lưu yêu cầu thành tác vụ và xử lý bất đồng bộ. Model đề xuất món và khẩu phần theo JSON Schema. Backend kiểm tra đầu ra, tính lại kcal từ dữ liệu danh mục rồi lưu thực đơn.

**Chatbot RAG.** Greenie trả lời câu hỏi tra cứu như “150 g nem lụi bao nhiêu đạm?” trực tiếp từ danh mục và hiển thị nguồn. Với câu hỏi cần tài liệu, backend chia PDF đã duyệt thành các đoạn theo trang, lập chỉ mục bằng embedding, tìm theo câu gốc và các bản viết lại song ngữ, rồi gộp kết quả bằng Reciprocal Rank Fusion (RRF). Backend đối chiếu mã trích dẫn với các đoạn đã truy xuất trước khi hiển thị câu trả lời.

Với câu trả lời trực tiếp từ danh mục NutriPlan, rê chuột hoặc chọn **Nguồn** dưới câu trả lời để xem thông tin tham chiếu.

**Hybrid Search.** Đặt `RAG_HYBRID_ENABLED=true` ở backend để kết hợp tìm kiếm vector và tìm từ khóa bằng PostgreSQL. Nhánh từ khóa chuẩn hóa dấu tiếng Việt và hỗ trợ khớp mã thực phẩm. Sau khi đổi biến trong Compose, chạy `docker compose up -d --build backend`. Flyway lập chỉ mục từ nội dung đã lưu, giữ nguyên embedding và trích dẫn. Dùng `RAG_HYBRID_ENABLED=false` để quay lại truy xuất vector. Xem [kết quả và cách chạy lại phép đo](docs/rag-hybrid-eval.md).

### Đánh giá retrieval

Trên bộ kiểm thử offline gồm **50 câu tiếng Việt có gán nhãn đoạn bằng chứng** từ hai PDF mẫu, truy vấn song ngữ nâng Evidence Hit@5 từ **50% (25/50) lên 94% (47/50)**. Đây là tỷ lệ câu có ít nhất một đoạn đúng trong năm kết quả đầu. Cấu hình gộp bằng RRF cũng đạt 94% trên bộ câu này. [Bộ câu hỏi](docs/fixtures/rag-evidence-50.tsv) · [Kết quả từng câu](docs/fixtures/rag-evidence-50-results.json)

## Chạy bằng Docker

Cần Docker Desktop ở chế độ Linux containers. Từ thư mục gốc, tạo `.env` từ mẫu nếu chưa có, rồi khởi động ứng dụng.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --build
docker compose restart gateway
docker compose ps
```

Mở **http://localhost:3000** để xem trang giới thiệu, hoặc truy cập trực tiếp công cụ công khai `/foods` (tra cứu thực phẩm Việt Nam) và `/calculator` (tính BMI, TDEE & lộ trình cân nặng mục tiêu) mà chưa cần đăng nhập. Chọn **Bắt đầu với NutriPlan** để đến màn hình đăng nhập và đăng ký tại `/app`. Nếu cổng đã được dùng, đổi `APP_PORT` hoặc `DB_PORT` trong `.env` theo dịch vụ cần đổi. Khi rebuild riêng `frontend` hoặc `backend`, nhớ chạy `docker compose restart gateway` để Nginx cập nhật IP mới (tránh `502`). Dùng `docker compose stop` để dừng và giữ dữ liệu.

Muốn dùng thực đơn AI và chatbot, điền `OPENAI_API_KEY` và `OPENAI_MODEL` trong `.env` (hỗ trợ cả OpenAI mặc định khi để trống `OPENAI_BASE_URL` lẫn Gemini tương thích OpenAI khi đặt `OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`). Có thể cấu hình thêm `OPENAI_FALLBACK_MODELS` (danh sách model dự phòng cách nhau bởi dấu phẩy, mặc định rỗng) để Backend tự động chuyển model khi gặp lỗi `429 Rate Limit`. Model chat cần hỗ trợ đầu ra có cấu trúc bằng JSON Schema. `OPENAI_EMBEDDING_MODEL` mặc định là `text-embedding-3-small` (hoặc `gemini-embedding-001` khi dùng Gemini). Câu hỏi kiến thức cần kho PDF đã được quản trị viên nạp, kiểm tra và kích hoạt. Các mẫu tra cứu cá nhân cục bộ không cần kho PDF hay khóa AI. Hồ sơ, chỉ số, tra cứu, nhật ký ăn, đi chợ, báo cáo và chỉnh thực đơn thủ công vẫn hoạt động đầy đủ khi chưa cấu hình AI.

Chế độ tài khoản mẫu dùng `DEMO_ENABLED` cùng các biến mật khẩu trong [.env.example](.env.example). Khi triển khai qua HTTPS, đặt `COOKIE_SECURE=true` và cấu hình `JWT_SECRET` bằng một khóa ngẫu nhiên ổn định, có ít nhất 32 byte trước khi mã hóa Base64.

## Chuẩn bị kho PDF

Compose khởi động dịch vụ với kho trống trên máy mới. Nếu đã có bản sao, [khôi phục cả PostgreSQL và kho PDF](#sao-lưu-và-khôi-phục).

### Nạp nhanh tự động bằng 1 lệnh (khuyên dùng cho thành viên mới)

Khi Docker đang chạy tại `http://localhost:3000` và `.env` đã cấu hình OpenAI hoặc Gemini key, chạy:

```powershell
node scripts/ingest-rag-corpus.mjs
```

Script tự đăng nhập Admin, nạp và kích hoạt đồng bộ **Hướng dẫn Dinh dưỡng Nền tảng (WHO & Viện Dinh dưỡng)** (`docs/fixtures/huong-dan-dinh-duong-nen-tang-who-vndd.pdf`), **40 trang thực phẩm Việt Nam phổ biến** trong `docs/corpus/bangthanhphanthucphamVN.pdf` (chia 4 nhóm để an toàn với giới hạn TPM), **FDA Food Allergies** và **Bảng Tổng Hợp Dị Ứng Thực Phẩm**.

### Nạp thủ công từng tài liệu qua giao diện Admin

1. Cấu hình `OPENAI_API_KEY`, `OPENAI_MODEL` hỗ trợ JSON Schema và `OPENAI_EMBEDDING_MODEL=text-embedding-3-small` ở backend. Vector dùng 1.536 chiều. Khởi động ứng dụng rồi đăng nhập Admin và mở **Tài liệu RAG**.
2. Nạp [Bảng thành phần thực phẩm Việt Nam (2007)](docs/corpus/bangthanhphanthucphamVN.pdf). Nhập đơn vị **Bộ Y tế · Viện Dinh dưỡng**, năm và phiên bản **2007**, trang **14,26**. Mở mục **Bản chép đối chiếu** và dán [JSON chép lại các hàng đã đối chiếu](docs/corpus/phase3-transcriptions.json) vào ô **Bản chép theo trang**. Giữ nguyên tệp PDF gốc.
3. Nạp [FDA Food Allergies: What You Need to Know](docs/fixtures/fda-food-allergies-2024.pdf). Nhập tổ chức **FDA**, năm và phiên bản **2024**, [URL nguồn](https://www.fda.gov/media/180903/download) và trang **1-2**.
4. Khi tài liệu chuyển sang **Chờ duyệt**, mở từng trang đích từ đoạn trích. Đối chiếu câu chữ hoặc giá trị và đơn vị rồi chọn **Kích hoạt**.

Dùng số trang tính từ đầu tệp PDF. Trang 14 và 26 của sách tương ứng trang in 1 và 13. Bản chép giúp tránh lỗi mã chữ và lẫn cột khi đọc bảng tự động.

Đăng nhập bằng tài khoản người dùng, hỏi về năng lượng của gạo nếp cái mã 1001 và kiểm tra tên nguồn. Hỏi thêm về cách ghi dị nguyên trên nhãn theo FDA và kiểm tra tên tài liệu FDA. Quản trị viên có thể đối chiếu các trang PDF 14 và 2 trong mục **Tài liệu RAG**. Với câu hỏi về lượng iốt trong món canh tự nấu, chatbot cần báo thiếu căn cứ.

Khi đổi model embedding, lập chỉ mục và duyệt lại nguồn dưới phiên bản mới trước khi thu hồi bản cũ. Giữ các bản ghi đã được trích dẫn. Đổi số chiều vector cần migration và lập lại chỉ mục.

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
- **Frontend.** Chạy `npm run typecheck`, `npm run lint` và `npm run build` trong `frontend/`. Dùng `npx playwright install chromium` rồi chạy `npm run test:e2e` (gồm cả `e2e/v2-expansion.spec.ts` cho 5 tính năng mở rộng) khi ứng dụng demo đang hoạt động. Playwright tạo dữ liệu kiểm thử trên môi trường đang chạy. Có thể đặt `E2E_BASE_URL` để chọn địa chỉ demo.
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

Trỏ môi trường kiểm tra vào database và kho PDF đã khôi phục. Đối chiếu checksum của tệp và kiểm tra tên nguồn trong một hội thoại mẫu. Giữ bản sao lưu ngoài Git vì có thể chứa dữ liệu tài khoản.

### Greenie và dữ liệu cá nhân

Flyway V35 thêm `chat_messages.read_context` để nhớ chủ đề và ngày tuyệt đối của lượt tra cứu. Thử “Hôm nay mình đã uống bao nhiêu nước?”, “Còn hôm qua?”, “Thực đơn mai có gì?” rồi “Còn bữa sáng?”. Câu phổ biến được xử lý trực tiếp, câu phức tạp cần mô hình phân loại. Lịch đã lưu, đề xuất và thực nạp là ba nguồn riêng. Hỏi tư vấn chỉ so sánh với mục tiêu hiện tại. Cần yêu cầu tạo rõ ràng để bắt đầu tác vụ.

Khi bật `RAG_HYBRID_ENABLED=true`, truy vấn một mã thực phẩm rõ ràng yêu cầu khớp mã cả với ứng viên vector. Các đoạn trùng nội dung chỉ chiếm một trong năm vị trí bằng chứng. Xem [đánh giá truy xuất](docs/rag-hybrid-eval.md).

Greenie phân tích nhật ký chỉ số trong 1–28 ngày. Thử “Phân tích cân nặng 7 ngày qua” rồi “Còn lượng nước thì sao?”. Các thống kê chỉ tính ngày đã ghi, kể cả giá trị 0 hợp lệ. Ngoài cân nặng và nước trên giao diện, chatbot đọc được dữ liệu giấc ngủ, số bước và năng lượng nhập thủ công nếu đã có. “Phân tích hồ sơ của tôi” đối chiếu cân nặng với đích và kcal mục tiêu với TDEE.
