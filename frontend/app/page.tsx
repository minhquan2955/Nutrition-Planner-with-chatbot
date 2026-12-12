import type { Metadata } from "next";
import Link from "next/link";
import { LandingMotion } from "./landing-motion";
import styles from "./landing.module.css";

export const metadata: Metadata = {
  title: "NutriPlan · Dinh dưỡng theo cách của bạn",
  description: "Xem chỉ số dinh dưỡng ước tính, lên thực đơn theo mức năng lượng mục tiêu và hỏi trợ lý AI có dẫn nguồn PDF.",
};

const features = [
  {
    title: "Chỉ số dinh dưỡng",
    description: "Lập hồ sơ để xem BMI, TDEE và mức năng lượng mục tiêu ước tính.",
    icon: "M3 3v18h18M8 16v-3m5 3V8m5 8V5",
  },
  {
    title: "Thực đơn một ngày",
    description: "Nhận gợi ý món ăn và khẩu phần dựa trên mức năng lượng mục tiêu của bạn.",
    icon: "M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 2-5 5-5 9h5",
  },
  {
    title: "Chatbot có dẫn nguồn",
    description: "Hỏi về dinh dưỡng và mở đúng trang PDF được trích dẫn trong câu trả lời.",
    icon: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4.5a8.5 8.5 0 1 1 15.5-4ZM9 10h7m-7 4h5",
  },
] as const;

export default function LandingPage() {
  return <div className={styles.page}>
    <a className={styles.skip} href="#landing-content">Đến nội dung chính</a>
    <main className={styles.main} id="landing-content" tabIndex={-1}>
      <section className={styles.frame} aria-labelledby="landing-title" data-enter>
        <div className={styles.scrim} aria-hidden="true" />

        <header className={styles.header}>
          <div className={`${styles.brand} ${styles.enter}`}>
            <svg width="42" height="42" viewBox="0 0 42 42" fill="currentColor" aria-hidden="true">
              <path d="M20 35C9 35 4 28 4 17c10 0 16 6 16 18Z" />
              <path d="M22 35C22 17 27 7 38 6c0 17-6 28-16 29Z" />
            </svg>
            <span>NutriPlan</span>
          </div>
          <nav className={`${styles.nav} ${styles.enter}`} aria-label="Điều hướng trang chủ">
            <a className={`${styles.cut} ${styles.glass} ${styles.featuresLink}`} href="#tinh-nang"><span>Tính năng</span></a>
            <Link className={`${styles.cut} ${styles.light}`} href="/app"><span>Đăng nhập</span></Link>
          </nav>
        </header>

        <div className={styles.hero}>
          <div className={styles.message}>
            <p className={`${styles.eyebrow} ${styles.enter}`}>Trợ lý dinh dưỡng AI</p>
            <h1 className={`${styles.title} ${styles.enter}`} id="landing-title">
              Dinh dưỡng <span>theo cách của bạn.</span>
            </h1>
          </div>

          <div className={styles.bottom}>
            <p className={`${styles.summary} ${styles.enter}`}>Xem chỉ số ước tính, nhận gợi ý thực đơn một ngày và hỏi chatbot có dẫn nguồn PDF.</p>
            <div className={`${styles.action} ${styles.enter}`}>
              <Link href="/app" className={`${styles.cut} ${styles.light} ${styles.cta}`}>
                <span>Bắt đầu với NutriPlan</span>
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M4 12h15m-6-6 6 6-6 6" />
                </svg>
              </Link>
              <a className={styles.scrollLink} href="#tinh-nang">
                Xem tính năng
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 4v15m-5-5 5 5 5-5" />
                </svg>
              </a>
            </div>
            <p className={`${styles.credit} ${styles.enter}`}>Đồ án thực tập cơ sở <span>Nhóm 9</span></p>
          </div>
        </div>
        <LandingMotion />
      </section>

      <section className={styles.featureSection} id="tinh-nang" aria-labelledby="features-title" tabIndex={-1}>
        <h2 id="features-title">Tính năng NutriPlan</h2>
        <ul className={styles.featureGrid}>
          {features.map(feature => <li className={styles.featureCard} key={feature.title}>
            <div className={styles.featureIcon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d={feature.icon} />
              </svg>
            </div>
            <h3>{feature.title}</h3>
            <p>{feature.description}</p>
          </li>)}
        </ul>
      </section>
    </main>
  </div>;
}
