import type { Metadata } from "next";
import Link from "next/link";
import { FeatureGrid } from "../feature-grid";
import { LandingFooter, LandingHeader } from "../landing-chrome";
import { LandingMotion } from "../landing-motion";
import { LandingSections } from "../landing-sections";
import styles from "../landing.module.css";

const title = "NutriPlan · Dinh dưỡng theo cách của bạn";
const description = "Công cụ dinh dưỡng tiếng Việt giúp bạn lập hồ sơ, lên thực đơn theo mục tiêu và tra cứu thông tin từ tài liệu PDF.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "NutriPlan", locale: "vi_VN", type: "website" },
  twitter: { card: "summary", title, description },
};

const features = [
  {
    id: "chi-so-dinh-duong",
    tag: "Chỉ số dinh dưỡng",
    title: "Chỉ số dinh dưỡng",
    description: "Lập hồ sơ để xem BMI, TDEE và mức năng lượng mục tiêu ước tính.",
    icon: "M3 3v18h18M8 16v-3m5 3V8m5 8V5",
    preview: <div className={styles.metricPreview}>
      {["BMI", "TDEE", "Kcal mục tiêu"].map(label => <div className={styles.metricRow} key={label}>
        <span>{label}</span><span className={styles.metricTrack}><i /></span>
      </div>)}
    </div>,
  },
  {
    id: "thuc-don",
    tag: "Thực đơn một ngày",
    title: "Thực đơn một ngày",
    description: "Nhận gợi ý món ăn và khẩu phần dựa trên mức năng lượng mục tiêu của bạn.",
    icon: "M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 2-5 5-5 9h5",
    preview: <div className={styles.mealPreview}>
      <div><span>Sáng</span><strong>Cháo yến mạch</strong></div>
      <div><span>Trưa</span><strong>Cơm gà áp chảo</strong></div>
      <div><span>Tối</span><strong>Canh đậu phụ</strong></div>
    </div>,
  },
  {
    id: "chatbot-pdf",
    tag: "Greenie",
    title: "Greenie trả lời có dẫn nguồn",
    description: "Hỏi Greenie về dinh dưỡng và mở đúng trang PDF được trích dẫn trong câu trả lời.",
    icon: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4.5a8.5 8.5 0 1 1 15.5-4ZM9 10h7m-7 4h5",
    preview: <div className={styles.chatPreview}>
      <span className={styles.chatQuestion}>Yến mạch có chất xơ không?</span>
      <span className={styles.chatAnswer}>Có, yến mạch chứa chất xơ.</span>
      <span className={styles.chatSource}><b>PDF</b> Trang trích dẫn <span>↗</span></span>
    </div>,
  },
] as const;

export default function LandingPage() {
  return <div className={`${styles.theme} ${styles.page}`}>
    <a className={styles.skip} href="#landing-content">Đến nội dung chính</a>
    <main className={styles.main} id="landing-content" tabIndex={-1}>
      <section className={styles.frame} id="trang-chu" aria-labelledby="landing-title" tabIndex={-1} data-enter>
        <div className={styles.scrim} aria-hidden="true" />

        <LandingHeader />

        <div className={styles.hero}>
          <div className={styles.message}>
            <p className={`${styles.eyebrow} ${styles.enter}`}>Ứng dụng dinh dưỡng cá nhân</p>
            <h1 className={`${styles.title} ${styles.enter}`} id="landing-title">
              Dinh dưỡng <span>theo cách của bạn.</span>
            </h1>
            <nav className={`${styles.tags} ${styles.enter}`} aria-label="Đi nhanh đến tính năng">
              {features.map(feature =>
                <a className={`${styles.cut} ${styles.glass}`} key={feature.id} href={`#${feature.id}`}>{feature.tag}</a>
              )}
            </nav>
          </div>

          <div className={styles.bottom}>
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

      <section className={`${styles.glassPanel} ${styles.featureSection}`} id="tinh-nang" aria-labelledby="features-title" tabIndex={-1}>
        <h2 id="features-title">Tính năng <span>NutriPlan</span></h2>
        <FeatureGrid>
          {features.map(feature => <li className={styles.featureCard} id={feature.id} key={feature.id} tabIndex={-1}>
            <div className={styles.featureCopy}>
              <div className={styles.featureIcon} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d={feature.icon} />
                </svg>
              </div>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </div>
            <div className={styles.featurePreview} aria-hidden="true">
              <div className={styles.previewContent}>{feature.preview}</div>
            </div>
          </li>)}
        </FeatureGrid>
      </section>
      <LandingSections />
    </main>
    <LandingFooter />
  </div>;
}
