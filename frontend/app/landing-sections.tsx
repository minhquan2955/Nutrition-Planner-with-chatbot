import styles from "./landing.module.css";

export function LandingSections() {
  const panelClass = `${styles.glassPanel} ${styles.infoSection}`;

  return <>
    <section className={panelClass} id="gioi-thieu" aria-labelledby="about-title" tabIndex={-1}>
      <h2 id="about-title">Giới thiệu <span>NutriPlan</span></h2>
      <div className={styles.infoContent}>
        <section>
          <h3>Nền tảng dinh dưỡng tiếng Việt</h3>
          <p>NutriPlan kết nối tính chỉ số cơ thể, thực đơn AI 7 ngày, nhật ký ăn uống thực tế, danh sách đi chợ, báo cáo tiến độ và tra cứu tài liệu trong cùng một nơi.</p>
        </section>
        <section>
          <h3>Thực đơn và theo dõi sát thực tế</h3>
          <p>Hệ thống ước tính nhu cầu năng lượng từ hồ sơ cá nhân, gợi ý thực đơn 1–7 ngày, tự động gom nguyên liệu đi chợ và tách bạch rõ giữa thực đơn dự kiến với lượng ăn thực tế mỗi ngày.</p>
        </section>
        <section>
          <h3>Đối chiếu nguồn gốc cùng Greenie</h3>
          <p>Khi câu trả lời của trợ lý Greenie có trích dẫn, bạn có thể mở trực tiếp đúng trang PDF gốc để đọc và kiểm chứng thông tin dinh dưỡng.</p>
        </section>
      </div>
    </section>

    <section className={panelClass} id="huong-dan" aria-labelledby="guide-title" tabIndex={-1}>
      <h2 id="guide-title">Hướng dẫn <span>sử dụng</span></h2>
      <ol className={`${styles.infoContent} ${styles.guideSteps}`}>
        <li>
          <h3>Dùng thử miễn phí hoặc tạo tài khoản</h3>
          <p>Tra cứu danh mục thực phẩm Việt Nam hoặc tính nhanh BMI, BMR, TDEE ngay mà không cần đăng nhập. Đăng ký tài khoản để lưu hồ sơ cá nhân và mở khóa toàn bộ không gian theo dõi.</p>
        </li>
        <li>
          <h3>Lập thực đơn và danh sách đi chợ</h3>
          <p>Mở mục Thực đơn để tạo gợi ý 1 hoặc 7 ngày theo mức năng lượng mục tiêu, chỉnh sửa món theo ý thích rồi mở mục Đi chợ để gom tự động khối lượng nguyên liệu cần mua.</p>
        </li>
        <li>
          <h3>Ghi nhật ký ăn uống và xem báo cáo</h3>
          <p>Ghi nhận món ăn thực tế theo từng bữa trong Nhật ký ăn, theo dõi cân nặng, lượng nước uống hằng ngày và xem biểu đồ tuân thủ mục tiêu 1, 7 hoặc 30 ngày tại mục Báo cáo.</p>
        </li>
        <li>
          <h3>Đặt câu hỏi và kiểm chứng nguồn PDF</h3>
          <p>Mở mục Greenie để hỏi đáp dinh dưỡng. Khi câu trả lời kèm trích dẫn, chọn nguồn để mở đúng trang trong tài liệu PDF gốc.</p>
        </li>
      </ol>
    </section>

    <section className={panelClass} id="cau-hoi-thuong-gap" aria-labelledby="faq-title" tabIndex={-1}>
      <h2 id="faq-title">Câu hỏi <span>thường gặp</span></h2>
      <div className={styles.infoContent}>
        <section>
          <h3>Tôi có cần tài khoản để dùng NutriPlan không?</h3>
          <p>Không bắt buộc. Bạn có thể dùng miễn phí công cụ Tra cứu thực phẩm và Máy tính BMI &amp; TDEE ngay mà không cần đăng nhập. Khi đăng ký tài khoản, bạn sẽ lưu được hồ sơ, tạo thực đơn 7 ngày, ghi nhật ký ăn uống, xem báo cáo và trò chuyện với Greenie.</p>
        </section>
        <section>
          <h3>Ai có thể xem chỉ số dinh dưỡng ước tính?</h3>
          <p>NutriPlan tính chỉ số ước tính (BMI, BMR, TDEE, tỷ lệ Macro và lượng nước khuyến nghị) cho người từ 18 tuổi trở lên.</p>
        </section>
        <section>
          <h3>Gợi ý thực đơn có xét dị ứng và ngân sách không?</h3>
          <p>Gợi ý dựa trên mức năng lượng mục tiêu và danh mục công thức sẵn có. Bạn có thể chỉnh sửa trực tiếp từng bữa ăn và nên tự kiểm tra dị ứng, thực phẩm cần tránh hoặc ngân sách phù hợp.</p>
        </section>
        <section>
          <h3>Greenie làm gì khi thiếu nguồn phù hợp?</h3>
          <p>Greenie sẽ thông báo chưa đủ căn cứ từ kho tài liệu PDF đã duyệt thay vì tự suy đoán. Bạn có thể hỏi cụ thể hơn về loại thực phẩm, cách chế biến hoặc đơn vị cần tra cứu.</p>
        </section>
      </div>
    </section>
  </>;
}
