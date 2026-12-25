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
      <Link className={styles.textLink} href="/foods">Tra cứu thực phẩm</Link>
      <Link className={styles.textLink} href="/calculator">Tính BMI &amp; TDEE</Link>
      <a className={styles.textLink} href="#tinh-nang">Tính năng</a>
      <a className={styles.textLink} href="#huong-dan">Hướng dẫn</a>
      <a className={styles.textLink} href="#cau-hoi-thuong-gap">Câu hỏi thường gặp</a>
    </nav>
    <Link className={`${styles.cut} ${styles.light} ${styles.enter} ${styles.loginLink}`} href="/app">Đăng nhập
      <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
        <path d="M5 19 19 5M6 5h13v13" />
      </svg>
    </Link>
  </header>;
}

export function LandingFooter() {
  return <footer className={styles.footer}>
    <a href="#trang-chu" className={`${styles.cut} ${styles.glass} ${styles.backToTop}`}>
      <span>Về đầu trang</span>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 19V5m-6 6 6-6 6 6" />
      </svg>
    </a>
  </footer>;
}
