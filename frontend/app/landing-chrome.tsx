import Image from "next/image";
import Link from "next/link";
import { ArrowUp, ArrowUpRight } from "lucide-react";
import { LUCIDE_STROKE } from "./icons";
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
      <ArrowUpRight size={17} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />
    </Link>
  </header>;
}

export function LandingFooter() {
  return <footer className={styles.footer}>
    <a href="#trang-chu" className={`${styles.cut} ${styles.glass} ${styles.backToTop}`}>
      <span>Về đầu trang</span>
      <ArrowUp size={18} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />
    </a>
  </footer>;
}
