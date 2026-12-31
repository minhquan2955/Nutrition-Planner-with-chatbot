# NutriPlan — hướng dẫn làm việc trong repo

NutriPlan là ứng dụng web tiếng Việt của nhóm 9, đồ án Thực tập cơ sở. Luồng demo đi từ đăng nhập, lưu hồ sơ, xem chỉ số ước tính và tạo thực đơn một ngày đến hỏi chatbot, xem tên tài liệu được trích dẫn và xem lại gợi ý. Quản trị viên chuẩn bị kho tài liệu trước buổi demo.

## Phạm vi và nguồn đối chiếu

- Khi xác định phạm vi nghiệm thu, tra [kế hoạch và user story](docs/Ke_hoach_TTCS_6_phase_va_User_Story.md). Ứng dụng còn hỗ trợ lịch 7 ngày, chỉnh thực đơn thủ công, nhật ký và checklist. Giữ các luồng này khi sửa phần dùng chung.
- Khi đối chiếu yêu cầu gốc, đọc [đặc tả](docs/PLAN%20%281%29.md) và [thiết kế 30 bảng](docs/Danh_sach_30_bang_CSDL.md). Giữ nguyên hai tài liệu này và bản Word kế hoạch gốc nếu có. Xác định hành vi hiện tại từ controller, nghiệp vụ, migration và test liên quan.
- Khi sửa giao diện, đọc [quy tắc Next.js của frontend](frontend/AGENTS.md) và phần tương ứng trong tài liệu Next.js cài cùng dự án. Viết nhãn, hướng dẫn và lỗi cho người dùng bằng tiếng Việt có dấu.

## Kiến trúc và đường đi của yêu cầu

[Docker Compose](docker-compose.yml) chạy [Nginx](infra/nginx.conf) cùng origin cho Next.js 16 và API Spring Boot 3.5. Backend Java 21 chia module, dùng JDBC với PostgreSQL 17 và pgvector. Các worker chạy trong backend, lưu trạng thái tác vụ ở PostgreSQL.

Bắt đầu ở [trang đăng nhập và không gian người dùng](frontend/app/app/page.tsx). Bảng dưới dùng đường dẫn tương đối từ [frontend/app](frontend/app), [vn.nutrition](backend/src/main/java/vn/nutrition) và [bộ test Java](backend/src/test/java/vn/nutrition).

| Khi sửa | Giao diện | Package và lớp xử lý chính | Test bắt đầu |
| --- | --- | --- | --- |
| Tài khoản và phiên | auth-form.tsx | auth · SecurityConfig, SessionJwt, SessionService, AuthService | Phase1ApiTest |
| Hồ sơ và chỉ số | components.tsx, dashboard.tsx, product-tour.tsx | profile · ProfileInput, ProfileService và calculation · NutritionCalculator | NutritionCalculatorTest, Phase1ApiTest |
| Nhật ký sức khỏe và checklist | metric-tracker.tsx, checklist.tsx, checklist-reminder.tsx | profile · DashboardController, ChecklistController | Phase1ApiTest |
| Tra cứu thực phẩm | catalog.tsx | foodlookup · FoodLookupController | MealPlanApiTest |
| Nhật ký ăn uống thực tế | food-diary.tsx, dashboard.tsx | fooddiary · FoodDiaryController, FoodDiaryService | FoodDiaryApiTest |
| Danh sách đi chợ tự động | grocery-list.tsx | grocery · GroceryController, GroceryService | GroceryApiTest |
| Báo cáo dinh dưỡng | reports.tsx | report · ReportController, ReportService | ReportApiTest |
| Công cụ công khai | foods/page.tsx, calculator/page.tsx, public-shell.tsx | pub · PublicToolsController, PublicToolsService | PublicToolsApiTest |
| Quản trị vận hành | admin-ops.tsx | admin · AdminOpsController, AdminOpsService | AdminOpsApiTest |
| Tạo và sửa thực đơn | meal-plan.tsx, meal-calendar.tsx, manual-meal-editor.tsx, lib/recipe-images.ts | mealplan · MealPlanController, MealPlans, MealPlanWorker, MealSuggestion, MealCatalog | MealSuggestionTest, OpenAiMealPlannerTest, MealPlanApiTest |
| Hội thoại và tạo thực đơn từ chat | chat.tsx | rag · ChatConversations, ChatIntentResolver, RagRetriever, RagAi | ChatIntentResolverTest, ChatApiTest, RagAiTest |
| Quản trị nguồn PDF | rag-documents.tsx | rag · RagDocuments, RagDocumentWorker, RagPdf | RagPdfTest, RagDocumentApiTest |

## Khi đổi API hoặc dữ liệu

1. Theo lời gọi qua [api.ts](frontend/lib/api.ts) đến controller dưới `/api/v1`. Cập nhật cả kiểu TypeScript, xử lý trạng thái rỗng (`204` thành `undefined`) và lỗi từ `common/ApiErrors` gồm `code`, `message`, `fieldErrors`, `traceId`.
2. Lấy chủ sở hữu từ `Account` đã xác thực. Backend kiểm tra JWT trong cookie HttpOnly, phiên phía server, vai trò và quyền trên từng bản ghi, kể cả tải PDF. Admin quản lý nguồn RAG, không được tự do xem hồ sơ hoặc hội thoại. Thử truy cập chéo bằng hai tài khoản.
3. Dùng hàm `api()` cho yêu cầu ghi để lấy CSRF và gửi `X-Session-Context` khi có. Header này giúp phát hiện form cũ sau khi đổi tài khoản ở tab khác. Giữ xử lý `SESSION_CHANGED`. Chỉ gửi tín hiệu đổi phiên qua localStorage. Riêng `/api/v1/public/**` là thao tác tra cứu/tính toán không ghi dữ liệu nên được miễn kiểm tra `X-Session-Context`.
4. Nếu đổi schema hoặc dữ liệu khởi tạo, thêm tệp Flyway `V<version>__mo_ta.sql` trong [migration](backend/src/main/resources/db/migration). Giữ nguyên migration đã áp dụng. Kiểm tra cả dữ liệu cũ và bản cài mới. Giữ phiên bản được tham chiếu để truy vết lịch sử.

## Quy tắc nghiệp vụ dễ bị ảnh hưởng

### Hồ sơ và nhật ký

- Mỗi tài khoản có tối đa một hồ sơ hiện tại. Kiểm tra `expectedVersion` khi sửa, tạo phiên bản mới và lưu kết quả cùng phiên bản quy tắc. Xóa hồ sơ bỏ dấu hiện tại, giữ lịch sử.
- **Cân nặng mục tiêu (`target_weight_kg`, `V32`):** Bắt buộc nhập với `LOSE` (`< weightKg`), `GAIN` (`> weightKg`), `MUSCLE` (`>= weightKg`); tự động gán bằng `weightKg` với `MAINTAIN`. Khi ghi cân nặng hằng ngày qua `DashboardController`, gọi `ProfileService.updateCurrentWeight` để giữ nguyên `targetWeightKg` kể cả khi người dùng đã chạm/vượt mốc mục tiêu.
- **Tổng quan & Điều hướng:** Mặc định mở đúng **ngày hôm nay** (`Asia/Ho_Chi_Minh`). Nút **`Hướng dẫn`** mở Product Tour Spotlight 6 bước (`product-tour.tsx`, Kiểu B cho user mới). Mọi tab trong `/app` đồng bộ URL `?tab=...` qua `history.pushState`/`popstate` để hỗ trợ nút Trở về/Tiến tới và F5 (`?tab=profile` tự ánh xạ sang `metrics`). Không trùng lặp form hồ sơ: mục **Chỉ số** (`/app?tab=metrics`) là nơi duy nhất nhập/sửa/xóa thông số cơ thể và xem phân tích BMI/TDEE/Macro/lộ trình; nút tài khoản góc trên phải mở thẳng mục **Tài khoản** (`/app?tab=account`) gồm ảnh đại diện, thông tin cá nhân, đổi mật khẩu, nhắc checklist và thẻ tóm tắt chỉ số chỉ đọc. Thẻ **Theo dõi sức khỏe** (`metric-tracker.tsx`) hiển thị trực tiếp 2 tab **Cân nặng** và **Lượng nước uống** (`+250/+500 ml`); backend giữ enum cũ để tương thích ngược.
- **AI Fallback:** Hỗ trợ `OPENAI_FALLBACK_MODELS` (mặc định rỗng để giữ nguyên hành vi OpenAI) trong `OpenAiEndpoint`, `RagAi`, `OpenAiMealPlanner` để tự động chuyển model khi gặp `429 Rate Limit` / `5xx`.
- Tính tuổi theo ngày sinh. Người dưới 18 tuổi vẫn lưu được hồ sơ hợp lệ với `metrics = null`. Kiểm tra cả hai phía mốc sinh nhật 18 tuổi. Các hệ số vận động, mục tiêu và phân bổ dinh dưỡng là tham số ước tính của dự án.
- Dùng ngày theo `Asia/Ho_Chi_Minh` cho nhật ký, checklist và lịch ăn. Đổi cân nặng hôm nay cập nhật hồ sơ hiện có và tính lại chỉ số. Ghi bù chỉ đổi nhật ký. Thực đơn đã lưu giữ mục tiêu lúc tạo.
- Mỗi mẫu checklist có chuỗi hoàn thành riêng. Sửa danh sách bắt đầu lại chuỗi của mẫu đó. Nhắc việc phụ thuộc quyền thông báo và tab đang đăng nhập.
- Tách bạch **Thực nạp thực tế (`food_diary_entries`)** với **Thực đơn dự kiến (`meal_plan_days`)**: không lấy số liệu thực đơn dự kiến thay cho nhật ký ăn uống và không hiển thị số liệu giả khi chưa ghi. Ghi nhanh từ thực đơn sao chép bản ghi độc lập sang `food_diary_entries`.
- Biểu đồ thực nạp 7 ngày trên Tổng quan khóa cố định theo tuần T2–CN đang xem. Chọn ngày đồng bộ thực nạp, thực đơn và ngày mở Nhật ký ăn. Tra cứu nằm trong menu chính. Hệ thống dùng bộ icon SVG **`lucide-react`** (`strokeWidth={1.8}`) tập trung qua [icons.tsx](frontend/app/icons.tsx) — khi cần thêm icon mới, đăng ký trong `iconMap` thay vì viết SVG rời.
- Trong Quản trị vận hành (`/api/v1/admin/**`), không cho phép tự khóa tài khoản đang đăng nhập hoặc khóa quản trị viên hoạt động cuối cùng; khi chuyển sang `LOCKED`, thu hồi toàn bộ phiên ngay lập tức. Khi Admin thêm/sửa `food_lookup`, kiểm tra `imageUrl` chỉ chấp nhận `/foods/...` hoặc `https://...`.

### Tra cứu và thực đơn

- Tra cứu theo **100 g phần ăn được**. Danh mục có 207 mục khởi tạo, gồm 187 mục có ảnh đến `V36` và 20 món Việt trong `V37`. Ghi trang in và mã món từ bảng chính khi thêm dữ liệu nhóm 15 của Viện Dinh dưỡng. Kiểm tra tra cứu và câu hỏi trực tiếp qua `CatalogChatAnswers` với tên có dấu và không dấu. Thực đơn dùng **kcal mỗi khẩu phần** từ danh mục công thức. Khi thêm món, lưu nguồn, trạng thái sống/chín, định lượng và số phần. Tránh đổi ml sang g khi thiếu hệ số. Xem [dữ liệu tra cứu](docs/Du_lieu_100_mon_tra_cuu.md) và [dữ liệu mẫu](docs/fixtures/README.md).
- Tạo bằng AI cần hồ sơ có chỉ số. `POST /meal-plan-jobs` trả `202` và `jobId`. Mỗi người chỉ có một tác vụ chờ hoặc đang chạy. Worker thử tối đa 3 lượt trong 180 giây kể từ khi gửi, bỏ kết quả muộn. Chỉ đọc `mealPlanId` khi tác vụ thành công.
- Khi đổi JSON Schema ở `OpenAiMealPlanner`, kiểm tra đồng thời `MealSuggestion`. Backend xác minh mã món, khẩu phần và tính lại kcal trước khi lưu toàn bộ trong một giao dịch. Bữa sáng có 2 món, trưa và tối mỗi bữa có 3–4 món gồm đúng một món tráng miệng. Lịch 7 ngày cần tổ hợp món khác nhau giữa các ngày.
- Ngày trống tự nhận gợi ý. Ngày đã có bản lưu giữ cả bản hiện tại và đề xuất chờ so sánh. Dùng `expectedSavedId` để tránh ghi đè thay đổi từ tab khác. Khi gặp `409`, tải lại ngày để người dùng quyết định. Lưu thủ công vẫn dùng được khi thiếu kcal mục tiêu và giữ đề xuất đang chờ.
- Hiển thị rõ giới hạn của gợi ý. Hệ thống chưa kiểm tra dị ứng, thực phẩm loại trừ hay ngân sách. Nội dung người dùng nêu trong chat không tạo ra các bảo đảm này.

### Chatbot và nguồn PDF

- Phân biệt câu hỏi kiến thức với yêu cầu tạo thực đơn. Lấy kiến thức từ PDF đã duyệt, số liệu thực đơn từ backend. Chỉ tạo tác vụ khi ý định đã rõ. Gửi lại cùng lượt dùng cùng `requestId` và nội dung để tránh ghi trùng. Kiểm tra cả câu hỏi nối tiếp và yêu cầu kết hợp.
- Chỉ tìm trong nguồn đang hoạt động với embedding tương thích. Gộp kết quả truy vấn gốc và bản viết lại song ngữ bằng RRF. Đối chiếu từng mã trích dẫn với tối đa 5 đoạn đã chọn cho lượt đó. Nếu thiếu bằng chứng hoặc có mã lạ, trả thông báo thiếu căn cứ. Nội dung PDF không được ra lệnh thay đổi dữ liệu. Tránh chẩn đoán và kê đơn.
- Nguồn của câu trả lời trực tiếp từ danh mục được trả qua `catalogSource` và hiển thị trong chú thích **Nguồn** dưới câu trả lời. Khi đọc lịch sử, tách chân đoạn nguồn cũ và bỏ nhãn nội bộ “khẩu phần mẫu Phase 1” khỏi chú thích.
- Khi sửa Hybrid Search, kiểm tra nhánh theo từ khóa tiếng Việt không dấu, quy tắc khớp mã thực phẩm và chế độ vector qua `RAG_HYBRID_ENABLED`. Dùng [quy trình eval](docs/rag-hybrid-eval.md) để đo truy xuất và đối chiếu câu trả lời với nguồn.
- Kiểm tra riêng mã trích dẫn, trang PDF vật lý và nội dung thực sự hỗ trợ câu trả lời. API hội thoại chỉ trả tên tài liệu. Quyền mở PDF thuộc API quản trị. Khi thu hồi, loại nguồn khỏi tìm kiếm và giữ bản chụp trích dẫn trong lịch sử. Xem [cách chuẩn bị kho](README.md#chuẩn-bị-kho-pdf) khi đổi model, nạp nguồn hoặc chạy demo.
- Giữ khóa và cấu hình OpenAI ở backend. Chỉ gửi ngữ cảnh cần cho từng thao tác. Giữ bí mật, thông tin đăng nhập, hồ sơ và hội thoại nguyên văn khỏi log chung và Git. Dùng trace ID để tra lỗi.

## Kiểm tra trước khi bàn giao

Khi sửa kiểu chữ, giữ các bộ ký tự tiếng Việt trong `frontend/app/fonts.css`. Dùng Be Vietnam Pro cho giao diện, Lora 600 cho tiêu đề lớn trang chủ và `tabular-nums` cho chỉ số dinh dưỡng.

Chọn kiểm thử theo phần thay đổi. Xem [README](README.md#phát-triển-và-kiểm-thử) để cấu hình môi trường và cổng.

- **Backend** — chạy `docker compose up -d db` tại gốc. Trong `backend/`, chạy lớp liên quan, ví dụ `.\mvnw.cmd test "-Dtest=MealPlanApiTest"`, rồi `.\mvnw.cmd verify` để kiểm tra tích hợp với PostgreSQL thật. Test tự động dùng AI giả lập. Kiểm tra cả đầu ra sai, timeout và dữ liệu ghi dở khi sửa worker.
- **Frontend** — trong `frontend/`, dùng `npm ci` khi cần cài phụ thuộc. Chạy `npm run typecheck`, `npm run lint` và `npm run build`. Với thay đổi luồng người dùng, chạy `npm run test:e2e` trên môi trường demo vì [Playwright](frontend/e2e) ghi dữ liệu. Kiểm tra bàn phím, tải/rỗng/lỗi và độ rộng 360, 768, 1440 px.
- **Dữ liệu mẫu** — chạy `python scripts/verify-fixtures.py` từ gốc với `pypdf`. Khi đánh giá tìm kiếm, dùng [50 câu có gán nhãn](docs/fixtures/rag-evidence-50.tsv). Hit@5 đo khả năng tìm thấy bằng chứng, độ đúng của câu trả lời cần đánh giá riêng.
- **Đồng bộ tài liệu bắt buộc (Docs-as-Code):** Mỗi lần thêm/sửa tính năng, đổi API, thêm migration hoặc thêm biến môi trường trong `.env.example`, **bắt buộc cập nhật đồng thời** [README.md](README.md), [AGENTS.md](AGENTS.md), [SYSTEM_OVERVIEW.md](docs/expansion/SYSTEM_OVERVIEW.md) và [USER_GUIDE.md](docs/expansion/USER_GUIDE.md) (nếu thay đổi luồng thao tác người dùng) ngay trong cùng đợt thay đổi để tài liệu luôn khớp 100% với mã nguồn. Giữ nguyên các tài liệu đặc tả gốc (`PLAN (1).md`, `Danh_sach_30_bang_CSDL.md`, `Ke_hoach_TTCS_6_phase_va_User_Story.md`, `Bao_cao_TTCS_FINAL.docx`).
- **Báo cáo** — ghi lệnh đã chạy, kết quả và phần chưa kiểm chứng. Khi nghiệm thu, gắn bằng chứng với mã US/FR/NFR/TC tương ứng. Tách kết quả giả lập khỏi số đo với OpenAI thật.

### Tra cứu cá nhân trong Greenie

- Kiểm tra `PersonalChat`, `ChatIntentResolver`, `ChatConversations`, `PersonalChatTest` và `ChatApiTest`. V35 lưu chủ đề và ngày ISO trong `read_context`. Chỉ dùng ngữ cảnh thuộc hội thoại hiện tại. Lấy lại dữ liệu theo Account mỗi lượt, không đưa kết quả cá nhân vào embedding hay prompt PDF.
- Phân biệt MENU (lịch), SUGGESTION (gợi ý gần nhất trong chat), INTAKE (nhật ký ăn) và ADVICE (so sánh chỉ đọc). Giữ luồng xác nhận ghi đè riêng. Kiểm tra câu nối tiếp qua giao năm, thiếu bản ghi, hai tài khoản, mã ngoài kho có vector gần và các đoạn trùng nội dung.

- Khi sửa `MetricAnalysis`, kiểm tra kỳ 1–28 ngày, thứ Hai đầu tuần, ngày trống, giá trị 0, một điểm, đổi chỉ số giữ kỳ và trường hợp cân nặng vượt mục tiêu. `read_context` dùng dạng `TOPIC:YYYY-MM-DD[:days]`, ngày đầu tính trong kỳ. Phân biệt ENERGY trong metric_diary với INTAKE trong food_diary_entries. Chỉ đối chiếu với mục tiêu hiện tại khi có chỉ số ước tính.
