# Phase 2 · Gợi ý thực đơn một ngày

US03 cung cấp danh mục món mẫu có định lượng và nguồn. US06 tạo gợi ý gồm bữa sáng, trưa và tối từ kcal mục tiêu và mục tiêu dinh dưỡng đã lưu. Giao diện dùng mục **Thực đơn** trong bố cục Phase 1 và cho mở lại gợi ý gần nhất. Danh sách lịch sử thuộc Phase 4.

## Nguồn danh mục

- [Bảng thành phần thực phẩm Việt Nam 2007](corpus/bangthanhphanthucphamVN.pdf) của Viện Dinh dưỡng cung cấp giá trị trên 100 g phần ăn được. Mỗi nguyên liệu nêu mã thực phẩm và số trang tính từ đầu tệp PDF.
- Bảng 100 công thức trong `docs/corpus` cung cấp tên, thành phần và định lượng của các công thức tham khảo. Migration ghi số dòng Excel của công thức được chọn và các điều chỉnh của phiên bản mẫu.
- Ba món đơn giản dùng [dữ liệu USDA SR28 đã đối chiếu ở Phase 1](fixtures/phase1-foods.json). Cam dùng khẩu phần 100 g phần ăn được từ dữ liệu tra cứu có sẵn.
- Migration V22 bổ sung 7 món từ [USDA FoodData Central, FNDDS 2021–2023](https://fdc.nal.usda.gov/download-datasets/) và 3 món từ [Bảng thành phần thực phẩm Nhật Bản, bổ sung 2023 của MEXT](https://www.mext.go.jp/a_menu/syokuhinseibun/index.htm). Mỗi món có cùng nguồn và giá trị trên 100 g phần ăn được trong Tra cứu và danh mục thực đơn. Món USDA dùng khối lượng khẩu phần đã chọn từ `food_portion.csv`. Món MEXT dùng khẩu phần mẫu 100 g. Các món này dùng số liệu của thực phẩm trong trạng thái được phục vụ. Danh mục có 24 món và 32 nguyên liệu có số liệu.
- Chuối tiêu, cam, xoài, dứa, dâu tây và đu đủ chín được đánh dấu là món tráng miệng.

Khẩu phần là quy ước của danh mục mẫu. Một số món dùng phiên bản rút gọn bỏ gia vị chưa định lượng hoặc xác định rõ loại nguyên liệu thay thế. Các món dùng số liệu sống được tính bằng lượng ăn được cân trước khi nấu. Cơm và trứng luộc từ USDA dùng lượng đã chín. Món rau xào dùng lượng dầu cân riêng bằng gam. Kcal của món mẫu là ước tính theo nguyên liệu đã ghi, với giả định phần đã cân đi vào món. Chưa có số đo khối lượng thành phẩm hay giá cho các món mới.

Ví dụ, một phần **Phở bò đơn giản** là một phần tư công thức mẫu. Bánh phở tươi 800 g × 143 kcal/100 g, thăn bò nạc sống 300 g × 127 kcal/100 g và hành tây sống 100 g × 41 kcal/100 g cho **391,5 kcal/khẩu phần**.

Trang **Tra cứu** có thêm 20 món đã chế biến từ nhóm 15, trang in 138–150 của [Bảng thành phần thực phẩm Việt Nam 2017](https://www.fao.org/food-composition/tables-and-databases/detail/%28viet-nam--2017%29-vietnamese-food-composition-table/en). Migration V17 ghi số trang và mã món trong bảng chính. Các giá trị áp dụng cho 100 g phần ăn được. Cột carbohydrate của nguồn 2017 dùng phương pháp tính theo hiệu số và bao gồm chất xơ.

Migration V23 bổ sung 100 món vào Tra cứu từ [danh sách USDA FNDDS 2021–2023](Du_lieu_100_mon_tra_cuu.md). Các giá trị giữ độ làm tròn của bảng nguồn đã chuẩn bị và tính trên 100 g phần ăn được.

## Luồng API và kiểm thử

| Endpoint | Hành vi |
|---|---|
| `GET /api/v1/foods`, `GET /api/v1/recipes` | Liệt kê nguyên liệu hoặc món đang hoạt động, trạng thái, nguồn và kcal |
| `GET /api/v1/food-lookup` | Liệt kê thực phẩm và món chế biến kèm kcal, đạm, béo và carbohydrate trên 100 g phần ăn được |
| `POST /api/v1/meal-plan-jobs` | Trả `202` cùng mã tác vụ. Chỉ một tác vụ đang chờ hoặc đang chạy cho mỗi người dùng |
| `GET /api/v1/meal-plan-jobs/{id}`, `GET /api/v1/meal-plan-jobs/latest` | Đọc trạng thái của chủ tài khoản |
| `GET /api/v1/meal-plans/{id}`, `GET /api/v1/meal-plans/latest` | Đọc gợi ý đã lưu của chủ tài khoản |
| `GET /api/v1/meal-plans/calendar?startDate=YYYY-MM-DD&dayCount=1` | Đọc ngày đã có thực đơn trong khoảng 1 hoặc 7 ngày, kèm gợi ý mới đang chờ so sánh |
| `PUT /api/v1/meal-plans/calendar/{date}` | Gửi `candidateId`, `overwrite` và tùy chọn `expectedSavedId` để giữ hoặc thay thực đơn trong ngày. Trả `409` nếu phiên bản cần so sánh đã thay đổi |
| `PUT /api/v1/meal-plans/calendar/{date}/manual` | Lưu một ngày do người dùng lập. Gửi `expectedSavedId` của bản đang chỉnh (hoặc `null` nếu ngày trống) và các bữa gồm mã món, khẩu phần. Trả `409` nếu ngày đã thay đổi |

Trang **Thực đơn** hiển thị lịch 1 hoặc 7 ngày. Lệnh tạo tác vụ nhận `startDate` và `dayCount` tùy chọn. Mỗi ngày trống tự nhận kết quả, còn ngày đã có thực đơn giữ bản hiện tại và chờ người dùng chọn sau khi đối chiếu món, khẩu phần và kcal. Khi nâng cấp, các ngày đã lưu dùng gợi ý thành công gần nhất của từng ngày. Các gợi ý đã tạo vẫn dùng được trong hội thoại qua mã thực đơn.

Người dùng có thể lập hoặc chỉnh thực đơn một ngày từ danh mục món có khẩu phần chuẩn ngay trên lịch. Chọn ít nhất một món, tối đa bốn món khác nhau mỗi bữa, mỗi món từ 0,25 đến 3 khẩu phần. Backend tự tính kcal theo danh mục và lưu phiên bản mới. Luồng thủ công chạy độc lập với tác vụ AI và vẫn dùng được khi chưa có kcal mục tiêu. Gợi ý AI đang chờ so sánh được giữ lại khi người dùng lưu bản thủ công.

Gợi ý AI có đúng 2 món bữa sáng và 3–4 món mỗi bữa trưa, tối, trong đó có đúng một món tráng miệng. AI ưu tiên 3 món cho bữa trưa và tối. Khi chỉnh thực đơn hoặc gợi ý mới trên lịch, nút **Đổi món** chọn món đang hoạt động trong danh mục, giữ khẩu phần và cập nhật kcal ước tính.

Các endpoint `latest` trả `204` khi chưa có dữ liệu. Tác vụ hết hạn sau 180 giây kể từ lúc gửi và dùng tối đa ba lượt gọi. Backend dùng Spring AI với JSON Schema, kiểm tra mã món và khẩu phần, tính kcal rồi lưu đầy đủ trong một giao dịch. Với gợi ý 7 ngày, mỗi ngày phải có một tổ hợp món riêng. Backend so sánh mã món của cả ba bữa và thử lại nếu hai ngày dùng cùng một nhóm món. Gợi ý tham khảo và không kiểm tra dị ứng, thực phẩm loại trừ hoặc ngân sách.

Các ca `MealSuggestionTest`, `OpenAiMealPlannerTest`, `MealPlanApiTest` và `phase2.spec.ts` bao phủ tính kcal, định dạng request, trường hợp từ chối hoặc sai đầu ra, quyền sở hữu, giới hạn thử lại, bỏ kết quả đến muộn và mở lại gợi ý trên giao diện.

Ngày 21/11/2026, bộ kiểm thử backend có 27 ca đạt với PostgreSQL 17/pgvector và Playwright có 6 ca đạt. Hai hồ sơ thử nghiệm đi từ nút **Tạo gợi ý** qua Next.js, Spring AI dùng phản hồi HTTP giả lập và PostgreSQL, sau đó mở lại gợi ý đã lưu. Giao diện được kiểm tra ở 360, 768 và 1440 px. Gọi OpenAI thật với hai hồ sơ mẫu, đánh giá chất lượng và đo độ lệch kcal thực nghiệm chưa thực hiện vì môi trường chưa cấu hình khóa và model.
