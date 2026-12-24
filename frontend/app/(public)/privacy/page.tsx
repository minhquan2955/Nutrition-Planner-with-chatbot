import type { Metadata } from "next";
import Link from "next/link";
import { LandingBrand, LandingFooter } from "../../landing-chrome";
import styles from "../../landing.module.css";

export const metadata: Metadata = {
  title: "Chính sách riêng tư · NutriPlan",
  description: "Phạm vi thu thập dữ liệu, bảo mật tài khoản và nguyên tắc gửi ngữ cảnh tới AI tại NutriPlan.",
};

export default function PrivacyPage() {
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
          <p className={styles.eyebrow}>Pháp lý &amp; Quyền riêng tư</p>
          <h1>Chính sách quyền riêng tư</h1>
          <p className={styles.legalLead}>
            NutriPlan cam kết bảo vệ dữ liệu tài khoản, hồ sơ dinh dưỡng và hội thoại cá nhân của bạn theo nguyên tắc tối thiểu hóa dữ liệu.
          </p>

          <section className={styles.legalSection}>
            <h2>1. Dữ liệu hệ thống lưu trữ</h2>
            <p>
              Khi bạn tạo tài khoản và sử dụng NutriPlan, hệ thống lưu thông tin đăng nhập (email, mật khẩu băm bằng BCrypt), hồ sơ dinh dưỡng theo phiên bản, nhật ký cân nặng/lượng nước, checklist, thực đơn và lịch sử hội thoại với trợ lý Greenie.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>2. Bảo vệ phiên đăng nhập &amp; phân quyền</h2>
            <p>
              Phiên đăng nhập sử dụng JWT trong cookie HttpOnly kết hợp xác thực phiên phía máy chủ và mã chống giả mạo CSRF. Dữ liệu cá nhân chỉ thuộc quyền truy cập của chính chủ tài khoản; quản trị viên chỉ quản lý kho tài liệu RAG và vận hành hệ thống, không được tự do xem hồ sơ hay hội thoại cá nhân.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>3. Phạm vi dữ liệu gửi tới dịch vụ AI</h2>
            <p>
              Hệ thống chỉ gửi phần ngữ cảnh tối thiểu cần thiết cho từng thao tác (ví dụ mục tiêu kcal/món ăn khi tạo thực đơn, hoặc câu hỏi và các đoạn trích PDF đã duyệt khi hỏi Greenie). Khóa API AI luôn được lưu bảo mật ở máy chủ, không lộ ra trình duyệt.
            </p>
          </section>

          <section className={styles.legalSection}>
            <h2>4. Kiểm soát dữ liệu của bạn</h2>
            <p>
              Bạn có thể cập nhật hoặc xóa hồ sơ dinh dưỡng hiện tại bất kỳ lúc nào trong mục Hồ sơ, cũng như đổi mật khẩu để đăng xuất toàn bộ các phiên đang mở.
            </p>
          </section>

          <div className={styles.legalFooterNav}>
            <Link href="/terms" className={styles.textLink}>Xem Điều khoản sử dụng →</Link>
            <Link href="/login" className={styles.textLink}>Quay lại Đăng nhập</Link>
          </div>
        </main>
      </div>
      <LandingFooter />
    </div>
  );
}
