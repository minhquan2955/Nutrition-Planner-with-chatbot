import type { Metadata } from "next";
import Link from "next/link";
import { FeatureGrid, type FeatureSlot } from "./feature-grid";
import { LandingFooter, LandingHeader } from "./landing-chrome";
import { LandingMotion } from "./landing-motion";
import { LandingSections } from "./landing-sections";
import styles from "./landing.module.css";

const title = "NutriPlan · Dinh dưỡng theo cách của bạn";
const description = "Nền tảng dinh dưỡng tiếng Việt giúp bạn tính BMI/TDEE, lập thực đơn AI 7 ngày, ghi nhật ký ăn uống, đi chợ và hỏi đáp Greenie dẫn nguồn PDF.";

export const metadata: Metadata = {
  title,
  description,
  openGraph: { title, description, siteName: "NutriPlan", locale: "vi_VN", type: "website" },
  twitter: { card: "summary", title, description },
};

const featureSlots: readonly FeatureSlot[] = [
  {
    id: "chi-so-dinh-duong",
    tag: "Chỉ số & Báo cáo",
    items: [
      {
        title: "Chỉ số dinh dưỡng",
        description: "Lập hồ sơ để ước tính BMI, BMR, TDEE, tỷ lệ Macro và nhu cầu nước mỗi ngày.",
        icon: "M3 3v18h18M8 16v-3m5 3V8m5 8V5",
        image: "/landing/previews/metrics.png",
        windowLabel: "NutriPlan · Chỉ số cơ thể",
      },
      {
        title: "Báo cáo tiến độ",
        description: "Biểu đồ thực nạp 1, 7 và 30 ngày, tỷ lệ tuân thủ mục tiêu và xu hướng cân nặng.",
        icon: "M3 17l5-5 4 3 7-8M15 7h4v4",
        image: "/landing/previews/reports.png",
        windowLabel: "NutriPlan · Báo cáo dinh dưỡng",
      },
    ],
  },
  {
    id: "thuc-don",
    tag: "Thực đơn & Nhật ký",
    items: [
      {
        title: "Thực đơn 7 ngày & Đi chợ",
        description: "Gợi ý bữa ăn 1–7 ngày theo mục tiêu, chỉnh sửa thủ công và gom danh sách đi chợ tự động.",
        icon: "M4 3v6a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 2-5 5-5 9h5",
        image: "/landing/previews/meals.png",
        windowLabel: "NutriPlan · Thực đơn dự kiến",
      },
      {
        title: "Nhật ký ăn uống thực tế",
        description: "Ghi nhận món ăn thực tế theo từng bữa, tính ngay kcal và đạm – tinh bột – béo đã nạp.",
        icon: "M7 4h10a2 2 0 0 1 2 2v13l-4-2-3 2-3-2-4 2V6a2 2 0 0 1 2-2Zm2 5h6m-6 4h4",
        image: "/landing/previews/diary.png",
        windowLabel: "NutriPlan · Nhật ký ăn uống",
      },
    ],
  },
  {
    id: "chatbot-pdf",
    tag: "Greenie & Tra cứu",
    items: [
      {
        title: "Greenie trả lời có dẫn nguồn",
        description: "Hỏi Greenie về dinh dưỡng và mở đúng trang PDF được trích dẫn trong câu trả lời.",
        icon: "M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l1.5-4.5a8.5 8.5 0 1 1 15.5-4ZM9 10h7m-7 4h5",
        image: "/landing/previews/greenie.png",
        windowLabel: "NutriPlan · Trợ lý Greenie",
      },
      {
        title: "Tra cứu thực phẩm miễn phí",
        description: "Tìm nhanh thực phẩm Việt Nam có dấu hoặc không dấu kèm ảnh thật và dinh dưỡng trên 100 g.",
        icon: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35",
        image: "/landing/previews/foods.png",
        windowLabel: "NutriPlan · Tra cứu thực phẩm",
      },
    ],
  },
] as const;

export default function LandingPage() {
  return <div className={`${styles.theme} ${styles.page}`}>
    <a className={styles.skip} href="#landing-content">Đến nội dung chính</a>
    <main className={styles.main} id="landing-content" tabIndex={-1}>
      <section className={styles.frame} id="trang-chu" aria-labelledby="landing-title" tabIndex={-1} data-enter>
        <LandingHeader />

        <div className={styles.hero}>
          <div className={styles.message}>
            <h1 className={`${styles.title} ${styles.enter}`} id="landing-title">
              Dinh dưỡng <span>theo cách của bạn.</span>
            </h1>
            <p className={`${styles.intro} ${styles.enter}`}>Lên thực đơn theo nhu cầu năng lượng của bạn. Hỏi Greenie và xem tài liệu được trích dẫn.</p>
            <Link href="/app" className={`${styles.cut} ${styles.light} ${styles.cta} ${styles.enter}`}>
              <span>Bắt đầu với NutriPlan</span>
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 12h15m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </div>

          <div className={styles.bottom}>
            <a className={`${styles.scrollLink} ${styles.enter}`} href="#tinh-nang">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                <path d="M12 4v15m-5-5 5 5 5-5" />
              </svg>
              Xem tính năng
            </a>
            <nav className={`${styles.tags} ${styles.enter}`} aria-label="Đi nhanh đến tính năng">
              {featureSlots.map(feature => <a key={feature.id} href={`#${feature.id}`}>
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d={feature.items[0].icon} />
                </svg>
                {feature.tag}
              </a>)}
            </nav>
          </div>
        </div>
        <LandingMotion />
      </section>

      <section className={`${styles.glassPanel} ${styles.featureSection}`} id="tinh-nang" aria-labelledby="features-title" tabIndex={-1}>
        <h2 id="features-title">Tính năng <span>NutriPlan</span></h2>
        <FeatureGrid slots={featureSlots} />
      </section>
      <LandingSections />
    </main>
    <LandingFooter />
  </div>;
}
