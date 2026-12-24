import type { Metadata } from "next";
import Link from "next/link";
import { LandingBrand, LandingFooter } from "../../landing-chrome";
import styles from "../../landing.module.css";

export const metadata: Metadata = {
  title: "Điều khoản sử dụng · NutriPlan",
  description: "Quy định sử dụng và thông báo miễn trừ trách nhiệm y khoa của NutriPlan.",
};

export default function TermsPage() {
  return (
    <div className={`${styles.theme} ${styles.page}`}>
      <div className={styles.legalShell} id="trang-chu">
        <header className={styles.header}>
          <LandingBrand href="/" />
          <div className={styles.legalHeaderActions}>
            <Link href="/" className={styles.textLink}>Trang chủ</Link>
            <Link href="/login" className={`${styles.cut} ${styles.light} ${styles.loginLink}`}>Đăng nhập</Link>
          </div>
        </header>
        <main className={`${styles.glassPanel} ${styles.legalCard}`}>
          <p className={styles.eyebrow}>Pháp lý &amp; Miễn trừ</p>
          <h1>Điều khoản sử dụng</h1>
          <p className={styles.legalLead}>
            Bằng việc sử dụng NutriPlan, bạn đồng ý với phạm vi tham khảo và các giới hạn dưới đây của hệ thống.
          </p>

          <section className={styles.legalSection}>
            <h2>1. Miễn trừ trách nhiệm y khoa</h2>
            <p>
              NutriPlan cung cấp công cụ ước tính chỉ số dinh dưỡng (BMI, BMR, TDEE), gợi ý thực đơn và giải đáp tài liệu tham khảo. Nội dung trên hệ thống <strong>không thay thế chẩn đoán, kê đơn hay tư vấn chuyên môn</strong> từ bác sĩ hoặc chuyên gia dinh dưỡng.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>2. Giới hạn của gợi ý thực đơn</h2>
            <p>
              Thực đơn gợi ý được tính toán dựa trên mức năng lượng mục tiêu và danh mục công thức mẫu hiện có. Hệ thống <strong>chưa tự động kiểm tra dị ứng thực phẩm, bệnh lý nền, thực phẩm cần loại trừ hay ngân sách cá nhân</strong>. Người dùng cần tự đối chiếu trước khi áp dụng.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>3. Trách nhiệm sử dụng tài khoản</h2>
            <p>
              Bạn chịu trách nhiệm bảo mật thông tin đăng nhập và đảm bảo số đo cơ thể tự khai báo là chính xác. Các chỉ số ước tính chỉ được tính cho người từ 18 tuổi trở lên.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>4. Nguồn tài liệu của trợ lý Greenie</h2>
            <p>
              Greenie chỉ trả lời câu hỏi kiến thức dựa trên kho tài liệu PDF đã được quản trị viên kiểm duyệt và kích hoạt. Khi thiếu căn cứ phù hợp, hệ thống sẽ thông báo rõ thay vì suy đoán.
            </p>
          </section>

          <div className={styles.legalFooterNav}>
            <Link href="/privacy" className={styles.textLink}>Xem Chính sách riêng tư →</Link>
            <Link href="/login" className={styles.textLink}>Quay lại Đăng nhập</Link>
          </div>
        </main>
      </div>
      <LandingFooter />
    </div>
  );
}
