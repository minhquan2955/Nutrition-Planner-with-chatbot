# NutriPlan — Hướng dẫn Sử dụng & Vận hành

Tài liệu hướng dẫn từng bước cách khởi chạy, cấu hình AI (OpenAI hoặc Gemini), sử dụng toàn bộ chức năng cho **Khách**, **Người dùng** và **Quản trị viên**.

---

## 1. Khởi chạy nhanh bằng Docker

Cần **Docker Desktop** (Linux containers). Tại thư mục gốc dự án:

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
docker compose up -d --build
docker compose ps
```

- Mở ứng dụng tại **http://localhost:3000**.
- **Lưu ý khi rebuild `frontend` hoặc `backend`:** luôn chạy kèm `docker compose restart gateway` để Nginx cập nhật IP mới (tránh lỗi `502 Bad Gateway`):
  ```powershell
  docker compose up -d --build frontend
  docker compose restart gateway
  ```
- **Dừng hệ thống (giữ nguyên dữ liệu DB & PDF):** `docker compose stop`.

### Cấu hình AI trong `.env` (tách biệt theo máy từng thành viên, không đẩy lên Git)

- **Nếu dùng OpenAI (mặc định):**
  ```env
  OPENAI_BASE_URL=
  OPENAI_API_KEY=sk-...
  OPENAI_MODEL=gpt-4o-mini
  OPENAI_FALLBACK_MODELS=
  OPENAI_EMBEDDING_MODEL=text-embedding-3-small
  ```
- **Nếu dùng Gemini API (tương thích OpenAI + tự động dự phòng khi chạm `429`):**
  ```env
  OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
  OPENAI_API_KEY=AIza...
  OPENAI_MODEL=gemini-3.5-flash-lite
  OPENAI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-3.8-flash
  OPENAI_EMBEDDING_MODEL=gemini-embedding-001
  ```

*(Khi chưa cấu hình AI, toàn bộ tính năng Hồ sơ, Chỉ số, Cân nặng mục tiêu, Tra cứu, Nhật ký ăn, Đi chợ, Báo cáo, Chỉnh thực đơn thủ công và Quản trị vẫn hoạt động bình thường.)*

---

## 2. Tài khoản mẫu khi bật `DEMO_ENABLED=true`

| Vai trò | Email | Mật khẩu mặc định (trong `.env`) |
| :--- | :--- | :--- |
| **Người dùng mẫu** | `user@example.test` | `DemoUser123!` |
| **Quản trị viên mẫu** | `admin@example.test` | `DemoAdmin123!` |

---

## 3. Luồng sử dụng cho Khách vãng lai (không cần đăng nhập)

1. **Trang chủ (`/`):** Xem tổng quan 6 tính năng chính qua 3 khung trượt ảnh giao diện thật, Giới thiệu, Hướng dẫn 4 bước và Câu hỏi thường gặp.
2. **Tra cứu thực phẩm (`/foods`):** Tìm theo tên có dấu hoặc không dấu, chẳng hạn `pho bo tai`, `banh khoai` hoặc `che buoi`. Chọn món để xem dinh dưỡng trên **100 g phần ăn được** và ảnh nếu có.
3. **Máy tính BMI & TDEE (`/calculator`):** Nhập ngày sinh, giới tính, chiều cao, cân nặng, mức vận động, mục tiêu và **Cân nặng mục tiêu (kg)** → xem ngay BMI, BMR, TDEE, kcal mục tiêu, Macro, nước và **ước tính số tuần đạt mục tiêu**. Bấm **Tạo tài khoản miễn phí** để mở thẳng màn hình Đăng ký (`/app?mode=register`).

---

## 4. Luồng sử dụng cho Người dùng (`ROLE_USER`)

1. **Đăng ký / Đăng nhập (`/app`):** Mật khẩu yêu cầu tối thiểu 12 ký tự. Lần đầu đăng nhập (khi chưa có hồ sơ) sẽ chuyển thẳng sang mục **Chỉ số (`/app?tab=metrics`)** để nhập thông số cơ thể và **Cân nặng mục tiêu (kg)**:
   - Chọn *Duy trì cân nặng*: tự khớp cân nặng hiện tại.
   - Chọn *Giảm cân* / *Tăng cân* / *Tăng cơ*: bắt buộc nhập cân nặng mục tiêu hợp lệ theo hướng mục tiêu; có cảnh báo an toàn tức thì nếu BMI tại mốc mục tiêu `< 18,5`.
2. **Tổng quan (`/app`):**
   - Mặc định luôn mở đúng **ngày hôm nay** (giờ Việt Nam `Asia/Ho_Chi_Minh`).
   - **Hướng dẫn tương tác (Product Tour):** Tài khoản mới thấy gợi ý nhẹ dưới nút **`Hướng dẫn`** cạnh ảnh đại diện; bấm **`Hướng dẫn`** bất cứ lúc nào để chạy trình chiếu Spotlight 6 bước (hỗ trợ phím `←`, `→`, `Esc`).
   - **Thực nạp trong ngày:** Chọn cột từ thứ Hai đến Chủ nhật để xem nhật ký và thực đơn cùng ngày. Dùng mũi tên để đổi tuần, bấm vào ngày cạnh tiêu đề để chọn ngày cụ thể hoặc chọn **Hôm nay** để quay lại. **Ghi nhật ký ăn** mở đúng ngày đã chọn. Dấu gạch ngang cho biết chưa có dữ liệu.
   - **Thực đơn dự kiến:** Trình chiếu ảnh thật luân phiên của các món trong từng bữa (Sáng / Trưa / Tối).
   - **Theo dõi sức khỏe:** Chuyển nhanh 2 tab **Cân nặng** (hiển thị tiến độ tới cân nặng mục tiêu) và **Lượng nước uống** (có nút cộng nhanh `+250 ml`, `+500 ml`), kèm 3 nút chọn ngày nhanh (`Ngày trước`, `Hôm nay`, `Ngày sau`).
   - **Checklist hôm nay:** Tích hoàn thành thói quen hằng ngày, theo dõi chuỗi ngày liên tiếp và cài đặt giờ nhắc.
3. **Nhật ký ăn (`/app?tab=diary`):** Thêm món đã ăn theo 4 bữa (Sáng, Trưa, Tối, Phụ), chỉnh khẩu phần theo gam, sửa/xóa bản ghi hoặc bấm **Ghi nhanh từ thực đơn đã lưu** (bấm lại sẽ tự động đồng bộ thay thế riêng phần từ thực đơn, không nhân đôi và vẫn giữ nguyên món tự thêm).
4. **Thực đơn (`/app?tab=meals`):** Xem lịch 1 ngày hoặc 7 ngày, bấm **Tạo thực đơn với AI** hoặc **Chỉnh thực đơn** thủ công. Ngày đã có thực đơn cũ sẽ giữ bản so sánh để người dùng quyết định **Dùng gợi ý mới**, **Giữ thực đơn cũ** hoặc **Chỉnh gợi ý mới** (lưu xong sẽ tự hoàn tất trạng thái *Cần xem lại*).
5. **Đi chợ (`/app?tab=grocery`):** Tự động gom khối lượng nguyên liệu (`g`/`kg`) từ thực đơn đã lưu theo **1 ngày** (mặc định từ hôm nay), **2 ngày**, **3 ngày** hoặc **7 ngày**, hiển thị chi tiết phân bổ từng ngày/bữa/món (gam), đánh dấu đã mua, lọc theo tên và sao chép danh sách.
6. **Báo cáo (`/app?tab=reports`):** Xem thống kê thực nạp theo **1 ngày / 7 ngày / 30 ngày**, tỷ lệ tuân thủ mục tiêu (±10%), biểu đồ phân bổ Protein–Carb–Fat, tiến độ cân nặng mục tiêu và lượng nước trung bình.
7. **Tra cứu (`/app?tab=catalog`), Chỉ số (`/app?tab=metrics`) & Tài khoản (`/app?tab=account`):**
   - **Tra cứu:** Mở từ menu chính và tìm theo tên có dấu hoặc không dấu.
   - **Chỉ số:** Nơi duy nhất nhập/sửa thông số cơ thể, cân nặng mục tiêu (hoặc xóa hồ sơ hiện tại) và xem ngay bảng phân tích BMI, BMR, TDEE, Macro cùng số tuần lộ trình.
   - **Tài khoản** *(bấm trực tiếp vào ảnh đại diện/tên ở góc trên phải)*: Quản lý **ảnh đại diện** (PNG/JPG/WebP ≤ 5 MB), tên hiển thị, ngày sinh, đổi mật khẩu, giờ nhắc checklist và xem thẻ tóm tắt chỉ số hiện tại kèm nút mở nhanh sang mục **Chỉ số**.
8. **Greenie (`/app?tab=chat`):** Đặt câu hỏi dinh dưỡng tiếng Việt, xem tên tài liệu được trích dẫn hoặc yêu cầu tạo thực đơn 1/7 ngày trong hội thoại (hội thoại tự động đặt tên theo câu hỏi đầu tiên; thực đơn 1 ngày từ chat yêu cầu bấm **Chấp nhận** / **Từ chối** trước khi lưu vào lịch, thực đơn 7 ngày tự lưu ngày trống và giữ bản so sánh cho ngày đã có thực đơn, kèm nút **Mở lịch Thực đơn →**).
   Với câu trả lời từ danh mục NutriPlan, rê chuột hoặc chạm vào chú thích **Nguồn** ở bên dưới để xem tham chiếu. Khi dùng bàn phím, chuyển tiêu điểm đến **Nguồn** rồi nhấn Enter.
9. **Điều hướng trình duyệt:** Tất cả tab đều đồng bộ URL `?tab=...`, hỗ trợ đầy đủ nút **Trở về (`<`)**, **Tiến tới (`>`)** và **F5 tải lại trang**.

---

## 5. Luồng sử dụng cho Quản trị viên (`ROLE_ADMIN`)

1. **Quản trị (`/app?tab=admin`):**
   - **Tổng quan hệ thống:** Xem số liệu tài khoản, hồ sơ, thực đơn, nhật ký, thực phẩm và tài liệu RAG.
   - **Tài khoản:** Tìm kiếm người dùng, chuyển trạng thái `ACTIVE` ↔ `LOCKED` (khi khóa sẽ thu hồi toàn bộ phiên đăng nhập ngay lập tức; hệ thống chặn tự khóa chính mình hoặc khóa Admin cuối cùng).
   - **Thực phẩm:** Thêm, sửa, xóa thực phẩm trong danh mục `food_lookup` (ảnh chỉ chấp nhận đường dẫn `/foods/...` hoặc `https://...`).
2. **Tài liệu RAG (`/app?tab=documents`):** Nạp tệp PDF (≤ 20 MB), dán bản chép đối chiếu nếu cần, kiểm tra từng đoạn trích với trang PDF gốc rồi **Kích hoạt** cho Greenie sử dụng hoặc **Thu hồi** khi cần ngừng nguồn cũ. Có thể chạy nhanh 1 lệnh nạp tự động toàn bộ kho tri thức (Hướng dẫn Dinh dưỡng Nền tảng WHO/Viện Dinh dưỡng + 40 trang Bảng thành phần thực phẩm Việt Nam + FDA + Dị ứng):
   ```powershell
   node scripts/ingest-rag-corpus.mjs
   ```

### Hỏi Greenie về món ăn

Hỏi “Chè bưởi có bao nhiêu kcal?” để xem số liệu trên 100 g, hoặc “150 g nem lụi bao nhiêu đạm?” để tính theo lượng ăn. Bạn có thể gõ tiếng Việt không dấu. Greenie hiển thị tên tài liệu, trang in và mã món dưới câu trả lời khi tra cứu các món mới.

### Hỏi Greenie về dữ liệu của bạn

- Hỏi “Hôm nay mình đã uống bao nhiêu nước?” rồi “Còn hôm qua?”. Nếu chưa ghi, Greenie sẽ báo thiếu dữ liệu. Mốc so sánh lấy từ hồ sơ hiện tại.
- “Chỉ số hôm qua” xem nhật ký. “Hồ sơ của tôi” xem thông số và mục tiêu hiện tại.
- “Thực đơn mai có gì?” xem lịch dự kiến. Hỏi tiếp “Còn bữa tối?” để xem riêng bữa đó. “Hôm nay mình đã ăn gì?” chỉ tính các món đã ghi vào nhật ký.
- “Tư vấn thực đơn mới cho tôi ngày mai” đối chiếu lịch với mục tiêu. Muốn tạo, nhắn “Lên thực đơn ngày mai giúp mình”. Hỏi “Gợi ý vừa tạo có gì?” để xem lại. Gợi ý chưa kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.

Bạn có thể hỏi “Phân tích các chỉ số mà tôi đã nhập trong 14 ngày qua”, “Cân nặng tuần này” rồi “Còn lượng nước thì sao?”. Greenie giữ khoảng ngày khi đổi chỉ số. “Tuần này” tính từ thứ Hai đến hôm nay, còn “7 ngày qua” tính cả hôm nay. Nếu chỉ hỏi “Phân tích cân nặng”, Greenie xem 7 ngày gần nhất. Hỏi “Phân tích hồ sơ của tôi” để so sánh cân nặng với mục tiêu và mức kcal mục tiêu với TDEE.

Nhật ký chỉ số hỗ trợ mỗi lần từ 1 đến 28 ngày theo giờ Việt Nam. Trung bình chỉ tính ngày có ghi. Với một ngày, Greenie tìm lần ghi gần nhất trong 27 ngày trước để so sánh. Khi xem nhiều ngày, mức tăng hoặc giảm là chênh lệch giữa lần ghi đầu và cuối kỳ. Mốc so sánh trong hồ sơ là mốc hiện tại, kể cả khi xem lại ngày cũ. Các tra cứu thực đơn và nhật ký ăn uống vẫn áp dụng cho từng ngày.

Câu trả lời cũ vẫn nằm trong hội thoại sau khi bạn sửa dữ liệu. Hỏi lại để lấy số liệu mới.
