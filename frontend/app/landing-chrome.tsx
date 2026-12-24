import Image from "next/image";
import Link from "next/link";
import styles from "./landing.module.css";

export function LandingBrand({ href, animated = false, className = "" }: { href: string; animated?: boolean; className?: string }) {
  return <Link href={href} aria-label="NutriPlan, trang chủ" className={`${styles.brand} ${animated ? styles.enter : ""} ${className}`}>
      <span className={styles.brandMark}>
        <Image src="/image.png" alt="" width={60} height={60} />
      </span>
      <span>NutriPlan</span>
  </Link>;
}

export function LandingHeader() {
  return <header className={styles.header}>
    <LandingBrand href="#trang-chu" animated />
    <nav className={`${styles.nav} ${styles.enter}`} aria-label="Điều hướng chính">
      <a className={styles.textLink} href="#tinh-nang">Tính năng</a>
      <a className={styles.textLink} href="#gioi-thieu">Giới thiệu</a>
      <a className={styles.textLink} href="#huong-dan">Hướng dẫn</a>
      <a className={styles.textLink} href="#cau-hoi-thuong-gap">Câu hỏi thường gặp</a>
    </nav>
    <Link className={`${styles.cut} ${styles.light} ${styles.enter} ${styles.loginLink}`} href="/login">Đăng nhập</Link>
  </header>;
}

export function LandingFooter() {
  return <footer className={styles.footer}>
    <a href="#trang-chu" className={styles.textLink}>Về đầu trang ↑</a>
    <nav className={styles.footerLinks} aria-label="Liên kết pháp lý">
      <Link href="/privacy" className={styles.textLink}>Chính sách riêng tư</Link>
      <Link href="/terms" className={styles.textLink}>Điều khoản sử dụng</Link>
    </nav>
    <p>Đồ án thực tập cơ sở · Nhóm 9</p>
  </footer>;
}
