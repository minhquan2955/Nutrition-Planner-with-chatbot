# Đánh giá Hybrid Search của NutriPlan

Ngày chạy 18/12/2026. PostgreSQL 17/pgvector, embedding `text-embedding-3-small`, model trả lời `gpt-6-luna`. Kết quả theo từng câu và nội dung trả lời nằm trong [dữ liệu eval](fixtures/rag-hybrid-eval-results.json).

## Truy xuất

Bộ mở rộng gồm 104 đoạn và 100 câu. Dữ liệu gồm 100 hàng từ bảng USDA FNDDS đã chuẩn hóa trong repo, hai trang PDF Việt Nam có bản chép và hai trang PDF FDA. Các hàng FNDDS đóng vai trò đoạn tìm kiếm có nhãn nguồn theo mã bản ghi. Bộ câu hỏi có 85 câu tìm được bằng chứng và 15 câu cố tình hỏi mã ngoài kho. Mỗi phương pháp dùng chung embedding đã lưu, bản viết lại cố định và giới hạn 5 đoạn. p95 tính trên 500 lần đo mỗi phương pháp sau lần làm nóng từng câu, gồm SQL và nhận kết quả qua JDBC.

| Phương pháp | Hit@1 | Hit@5 | MRR@5 | p95 truy xuất |
| --- | ---: | ---: | ---: | ---: |
| Vector + RRF | 57/85 (67,1%) | 66/85 (77,6%) | 0,7157 | 28,44 ms |
| Từ khóa | 81/85 (95,3%) | 85/85 (100%) | 0,9765 | 9,31 ms |
| **Hybrid** | **83/85 (97,6%)** | **85/85 (100%)** | **0,9882** | **33,02 ms** |

Hybrid nâng Hit@1 của câu tra mã từ 0/20 lên 20/20, câu không dấu từ 17/20 lên 20/20 và câu nối tiếp từ 7/10 lên 10/10. Câu song ngữ giữ 4/5 ở vị trí đầu. p95 truy xuất tăng 4,58 ms trên môi trường đo này.

Với 50 câu cũ, phép đo phát lại các truy vấn đã lưu trên bốn đoạn theo trang PDF. Bộ đo lịch sử dùng sáu đoạn, nên chỉ so sánh trực tiếp ba phương pháp trong lượt chạy mới. Tất cả đạt Hit@5 **47/50 (94%)**. Hybrid giảm Hit@1 từ 43/50 xuống 40/50 và MRR@5 từ 0,8850 xuống 0,8700, tập trung ở câu về FDA. Giữ `RAG_HYBRID_ENABLED=false` mặc định để có thể bật theo môi trường và tiếp tục kiểm tra xếp hạng tài liệu song ngữ.

## Câu trả lời từ OpenAI

Chạy 21 câu lấy từ bộ mở rộng, ba câu mỗi nhóm, và so sánh 42 lượt sinh câu trả lời. Bộ kiểm tự động đối chiếu giá trị và đơn vị dự kiến, mã bằng chứng được trích dẫn và việc từ chối khi thiếu căn cứ. Đã đọc lại câu trả lời trong mẫu và đối chiếu các trích dẫn PDF FDA theo trang. Các đoạn FNDDS được đối chiếu theo mã hàng của bảng tra cứu. Thứ tự đoạn đưa vào model của 42 lượt giống bản truy xuất cuối.

| Chỉ số | Vector + RRF | Hybrid |
| --- | ---: | ---: |
| Đạt kiểm tra câu trả lời | 18/21 | 21/21 |
| Câu tra mã có đáp án đúng kèm nguồn | 0/3 | 3/3 |
| Câu ngoài kho trả lời sai | 0/3 | 0/3 |
| Lỗi gọi model | 0 | 0 |
| Token đầu vào | 19.646 | 19.687 |
| Token đầu ra | 1.234 | 1.436 |
| p95 sinh câu trả lời trong mẫu | 2,64 giây | 3,02 giây |

Ví dụ, với mã `2707125`, vector báo thiếu căn cứ. Hybrid tìm đúng hàng và trả **37 kcal trên 100 g phần ăn được**. Cả hai nhánh vector và hybrid đều tìm thấy ứng viên cho 15 mã ngoài kho. Trong ba câu ngoài kho đưa tới OpenAI, model đã từ chối cả ba cho mỗi phương pháp. Cần tiếp tục đo tỷ lệ từ chối với các dạng câu hỏi khác.

Mẫu mở rộng có nhiều câu được tạo từ các hàng đã biết và bản viết lại cố định. Kết quả mô tả lợi ích trên các loại truy vấn đã đo. Độ trễ toàn lượt chat còn phụ thuộc phân loại ý định, embedding và tải thực tế. Điểm đạt của câu trả lời đo các yếu tố đã gán nhãn trong mẫu.

## Kiểm thử tích hợp

- Maven `verify` trên PostgreSQL riêng đạt 89 ca. Ca eval có phí được chạy theo lệnh riêng.
- Kiểm tra V26 trên một hàng có sẵn xác nhận chỉ mục từ khóa được tạo và dữ liệu embedding giữ nguyên.
- `ChatApiTest` với `RAG_HYBRID_ENABLED=true` đạt 15/15 ca. Các ca bao phủ nguồn thu hồi, câu hỏi thiếu căn cứ, citation ID giả và việc tìm đúng mã khi điểm vector thấp.
- Playwright `e2e/phase3.spec.ts` đạt 3/3 ca với API giả lập.

## Chạy lại

1. Chạy PostgreSQL/pgvector theo README. Từ gốc repo, chạy `python scripts/prepare-rag-hybrid-eval.py` với `pypdf`.
2. Trong `backend/`, đặt `RAG_RUN_EVAL=true` và chạy `.\mvnw.cmd test "-Dtest=RagHybridEvalTest"`. Test dùng schema `rag_hybrid_eval` trên cổng mặc định 5433 hoặc `TEST_DB_PORT`. Lần đầu cần biến môi trường OpenAI để tạo embedding. Các lần sau dùng lại cache dưới `backend/target` nếu bộ dữ liệu và model embedding trùng khớp.
3. Đặt thêm `RAG_EVAL_CORPUS=legacy` để đo 50 câu cũ. Để đo sinh câu trả lời cho bộ mở rộng, bỏ biến đó và đặt `RAG_EVAL_LIVE=true`. Bước sinh câu trả lời gọi OpenAI có phí.
4. Từ gốc repo, chạy `python scripts/summarize-rag-hybrid-eval.py` hoặc thêm `--legacy`. Kết quả chi tiết nằm trong `backend/target/rag-hybrid-*-results.json`.

## Đo lại ngày 26/12/2026 với V35

Chạy `RagHybridEvalTest` trên PostgreSQL 17/pgvector riêng với hai bộ embedding đã lưu và `RAG_EVAL_LIVE=false`. Bản Hybrid yêu cầu khớp mã đơn ở cả hai nhánh và loại các đoạn trùng nội dung sau khi xếp hạng. Trên bộ mở rộng, Hit@1 đạt 83/85, Hit@5 đạt 85/85 và MRR@5 đạt 0,9882. Số câu ngoài kho còn ứng viên giảm từ 15/15 xuống 0/15. Trên bộ cũ, Hit@1 đạt 40/50, Hit@5 đạt 47/50 và MRR@5 đạt 0,8700. Các chỉ số tìm đúng bằng chứng không đổi so với lần đo trước. Phép đo này dùng truy vấn cố định, chưa đánh giá bộ phân loại mới hay câu trả lời sinh bởi mô hình thật.

Phần hội thoại tham khảo [CONQRR](https://aclanthology.org/2022.emnlp-main.679/) về việc viết lại câu hỏi nối tiếp thành truy vấn độc lập và [HybridQA](https://aclanthology.org/2020.findings-emnlp.91/) về câu hỏi cần dữ liệu bảng và văn bản. NutriPlan dùng truy vấn nghiệp vụ cho số liệu cá nhân và kiểm tra trích dẫn riêng cho phần kiến thức PDF.
