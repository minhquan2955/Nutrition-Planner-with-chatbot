import Link from "next/link";
import styles from "./landing.module.css";

export function LandingBrand({ href, animated = false }: { href: string; animated?: boolean }) {
  return <Link href={href} aria-label="NutriPlan, trang chủ" className={`${styles.brand}${animated ? ` ${styles.enter}` : ""}`}>
      <svg width="42" height="42" viewBox="0 0 42 42" fill="currentColor" aria-hidden="true">
        <path d="M20 35C9 35 4 28 4 17c10 0 16 6 16 18Z" />
        <path d="M22 35C22 17 27 7 38 6c0 17-6 28-16 29Z" />
      </svg>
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
    <Link className={`${styles.cut} ${styles.light} ${styles.enter} ${styles.loginLink}`} href="/app">Đăng nhập</Link>
  </header>;
}

export function LandingFooter() {
  return <footer className={styles.footer}>
    <a href="#trang-chu" className={styles.textLink}>Về đầu trang ↑</a>
    <p>Đồ án thực tập cơ sở · Nhóm 9</p>
  </footer>;
}
