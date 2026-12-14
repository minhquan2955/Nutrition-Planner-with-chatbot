# Hướng dẫn agent thu thập dữ liệu món cho Tra cứu NutriPlan

Tìm và đối chiếu dữ liệu dinh dưỡng cho danh sách món, nhóm món hoặc số lượng mà người giao việc yêu cầu. Bàn giao một bảng Markdown theo mẫu dưới đây, mỗi dòng ứng với một món ở một trạng thái chế biến. Phạm vi mặc định là dữ liệu để nhập vào Tra cứu. Nếu được giao cả việc nhập dữ liệu, đọc [hướng dẫn repo](../AGENTS.md) và đối chiếu [schema Tra cứu](../backend/src/main/resources/db/migration/V14__food_lookup.sql) trước khi sửa mã.

## 1. Tìm bản ghi gốc

1. Ưu tiên bảng thành phần thực phẩm của cơ quan chuyên môn, bản tải chính thức hoặc API. Có thể bắt đầu với [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) và [MEXT Nhật Bản](https://fooddb.mext.go.jp/). Với món Việt, ưu tiên bản ghi mô tả đúng món và cách chế biến.
2. Mở bản ghi gốc hoặc đọc trực tiếp bảng dữ liệu đã tải. Xác nhận tên gốc, trạng thái chế biến, đơn vị và cơ sở tính. Ghi URL trực tiếp của bản ghi web hoặc API và mã gốc nếu có. Nếu dùng tệp tải từ web, ghi link tải cùng trang PDF hoặc sheet và mã dòng để tìm lại món.
3. Nếu nguồn đầu thiếu món hoặc thiếu thông tin để xác nhận, tra tiếp nguồn chính thức khác. Chỉ dùng một bản ghi cho mỗi dòng để các giá trị cùng mô tả một món. Nếu có nhiều bản ghi phù hợp, chọn bản mô tả sát nhất và ghi phiên bản.

Hoàn tất bước này khi mỗi món đưa vào bảng có bản ghi gốc mở lại được. Nếu vẫn thiếu món, ghi món đó và lý do trong mục **Chưa đủ dữ liệu**.

## 2. Chuẩn hóa và kiểm tra số liệu

- Ghi năng lượng bằng **kcal**, đạm, béo và carbohydrate bằng **gam**, tất cả trên **100 g phần ăn được** ở trạng thái của bản ghi. Lấy đạm tổng, béo tổng và carbohydrate tổng. Nếu định nghĩa carbohydrate của nguồn cần làm rõ, ghi chú bên dưới bảng.
- Dùng trực tiếp số liệu đã tính trên 100 g. Nếu nguồn tính theo khẩu phần và công bố khối lượng phần ăn được, tính `giá trị trên 100 g = giá trị mỗi khẩu phần × 100 / khối lượng khẩu phần (g)`. Ghi lại giá trị gốc, số gam và phép tính trong mục **Ghi chú quy đổi**. Nếu nguồn chỉ ghi tô, cốc hoặc ml, tìm khối lượng tương ứng của chính bản ghi. Khi thiếu căn cứ quy đổi, để trống các giá trị liên quan và ghi lý do.
- Dùng dấu chấm thập phân, tối đa ba chữ số sau dấu chấm. Giữ ô trống khi nguồn thiếu giá trị hoặc ghi lượng vết. Chỉ dùng `0` khi nguồn công bố giá trị bằng 0.
- Giữ nguyên cách chế biến và phần ăn được khi dịch tên món. Nếu có mã gốc, tạo mã ổn định theo nguồn, ví dụ `usda-fdc-2709283`. Đối chiếu mã và tên kèm trạng thái chế biến để loại dòng trùng trong bảng. Nếu truy cập được repo, đối chiếu thêm các migration đã nhập dữ liệu Tra cứu.

## 3. Bàn giao bảng Markdown

Giữ nguyên thứ tự cột và điền tên của từng món. Mã món có thể để trống nếu chưa xác định được mã ổn định. Trạng thái có thể để trống nếu nguồn thiếu thông tin.

| Mã món | Tên món tiếng Việt | Trạng thái chế biến | Năng lượng (kcal) | Đạm (g) | Béo (g) | Carbohydrate (g) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| | | | | | | |

Dưới bảng, ghi tổng số món đã đối chiếu và mục **Link nguồn**. Mỗi link đi kèm mã hoặc tên món tương ứng. Người nhập dùng link này để điền thông tin nguồn mà cơ sở dữ liệu yêu cầu. Thêm **Ghi chú quy đổi** hoặc **Chưa đủ dữ liệu** nếu có.

Trước khi gửi, kiểm tra mỗi dòng có đúng bảy cột, có link đối chiếu được và mọi giá trị dinh dưỡng đều tính trên 100 g phần ăn được.

## Ví dụ đã điền

| Mã món | Tên món tiếng Việt | Trạng thái chế biến | Năng lượng (kcal) | Đạm (g) | Béo (g) | Carbohydrate (g) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| usda-fdc-2709283 | Dâu tây tươi | Tươi, phần ăn được | 36 | 0.64 | 0.22 | 7.96 |

**Link nguồn**

- `usda-fdc-2709283` — [Bản ghi dâu tây của USDA](https://fdc.nal.usda.gov/food-details/2709283/nutrients).
