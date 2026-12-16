import styles from "./landing.module.css";

export function LandingSections() {
  const panelClass = `${styles.glassPanel} ${styles.infoSection}`;

  return <>
    <section className={panelClass} id="gioi-thieu" aria-labelledby="about-title" tabIndex={-1}>
      <h2 id="about-title">Giới thiệu <span>NutriPlan</span></h2>
      <div className={styles.infoContent}>
        <section>
          <h3>Đồ án của nhóm 9</h3>
          <p>NutriPlan là ứng dụng web tiếng Việt được phát triển trong đồ án Thực tập cơ sở. Ứng dụng kết nối hồ sơ dinh dưỡng, gợi ý bữa ăn và tra cứu tài liệu trong cùng một nơi.</p>
        </section>
        <section>
          <h3>Cách NutriPlan tạo gợi ý</h3>
          <p>NutriPlan ước tính nhu cầu năng lượng từ hồ sơ của bạn. Gợi ý bữa ăn chọn món và khẩu phần từ danh mục mẫu theo mức năng lượng mục tiêu.</p>
        </section>
        <section>
          <h3>Cách kiểm tra nguồn của Greenie</h3>
          <p>Khi câu trả lời có trích dẫn, bạn có thể mở trang PDF tương ứng để đọc tài liệu gốc và đối chiếu nội dung.</p>
        </section>
      </div>
    </section>

    <section className={panelClass} id="huong-dan" aria-labelledby="guide-title" tabIndex={-1}>
      <h2 id="guide-title">Hướng dẫn <span>sử dụng</span></h2>
      <ol className={`${styles.infoContent} ${styles.guideSteps}`}>
        <li>
          <h3>Thiết lập hồ sơ</h3>
          <p>Đăng ký hoặc đăng nhập, mở mục Hồ sơ và lưu thông tin cơ bản, mức vận động và mục tiêu của bạn. Sau đó, xem các chỉ số ước tính trong ứng dụng.</p>
        </li>
        <li>
          <h3>Tạo gợi ý thực đơn</h3>
          <p>Mở mục Thực đơn, chọn ngày và yêu cầu gợi ý. Khi có kết quả, xem món ăn, khẩu phần và đối chiếu tổng kcal ước tính với mức mục tiêu.</p>
        </li>
        <li>
          <h3>Đặt câu hỏi và mở nguồn</h3>
          <p>Mở mục Greenie và nhập câu hỏi dinh dưỡng. Nếu câu trả lời có trích dẫn, chọn nguồn để mở đúng trang trong tài liệu PDF.</p>
        </li>
      </ol>
    </section>

    <section className={panelClass} id="cau-hoi-thuong-gap" aria-labelledby="faq-title" tabIndex={-1}>
      <h2 id="faq-title">Câu hỏi <span>thường gặp</span></h2>
      <div className={styles.infoContent}>
        <section>
          <h3>Tôi có cần tài khoản để dùng NutriPlan không?</h3>
          <p>Bạn có thể xem phần giới thiệu mà không cần tài khoản. Hãy đăng nhập để lưu hồ sơ, tạo gợi ý thực đơn và trò chuyện với Greenie.</p>
        </section>
        <section>
          <h3>Ai có thể xem chỉ số dinh dưỡng ước tính?</h3>
          <p>NutriPlan tính chỉ số ước tính cho người từ 18 tuổi sau khi lưu hồ sơ cơ bản.</p>
        </section>
        <section>
          <h3>Gợi ý thực đơn có xét dị ứng và ngân sách không?</h3>
          <p>Gợi ý dựa trên mức năng lượng mục tiêu và danh mục món mẫu. Khi chọn món, bạn cần tự kiểm tra dị ứng, thực phẩm muốn loại trừ và ngân sách.</p>
        </section>
        <section>
          <h3>Greenie làm gì khi thiếu nguồn phù hợp?</h3>
          <p>Greenie báo chưa đủ căn cứ để trả lời từ kho tài liệu. Bạn có thể thử hỏi cụ thể hơn về loại thực phẩm, cách chế biến hoặc đơn vị cần tra cứu.</p>
        </section>
      </div>
    </section>
  </>;
}
