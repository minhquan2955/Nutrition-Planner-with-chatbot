import type { Metadata } from "next";
import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { FeatureGrid, type FeatureSlot } from "./feature-grid";
import { Icon, LUCIDE_STROKE } from "./icons";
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
        icon: "reports",
        image: "/landing/previews/metrics.png",
        windowLabel: "NutriPlan · Chỉ số cơ thể",
      },
      {
        title: "Báo cáo tiến độ",
        description: "Biểu đồ thực nạp 1, 7 và 30 ngày, tỷ lệ tuân thủ mục tiêu và xu hướng cân nặng.",
        icon: "trending_up",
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
        icon: "restaurant_menu",
        image: "/landing/previews/meals.png",
        windowLabel: "NutriPlan · Thực đơn dự kiến",
      },
      {
        title: "Nhật ký ăn uống thực tế",
        description: "Ghi nhận món ăn thực tế theo từng bữa, tính ngay kcal và đạm – tinh bột – béo đã nạp.",
        icon: "diary",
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
        description: "Hỏi Greenie về dinh dưỡng và xem tên tài liệu được trích dẫn trong câu trả lời.",
        icon: "smart_toy",
        image: "/landing/previews/greenie.png",
        windowLabel: "NutriPlan · Trợ lý Greenie",
      },
      {
        title: "Tra cứu thực phẩm miễn phí",
        description: "Tìm nhanh thực phẩm Việt Nam có dấu hoặc không dấu kèm ảnh thật và dinh dưỡng trên 100 g.",
        icon: "search",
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
            <p className={`${styles.intro} ${styles.enter}`}>Lên thực đơn theo nhu cầu năng lượng của bạn. Hỏi Greenie và xem tên tài liệu được trích dẫn.</p>
            <Link href="/app" className={`${styles.cut} ${styles.light} ${styles.cta} ${styles.enter}`}>
              <span>Bắt đầu với NutriPlan</span>
              <ArrowRight size={19} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />
            </Link>
          </div>

          <div className={styles.bottom}>
            <a className={`${styles.scrollLink} ${styles.enter}`} href="#tinh-nang">
              <ArrowDown size={18} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />
              Xem tính năng
            </a>
            <nav className={`${styles.tags} ${styles.enter}`} aria-label="Đi nhanh đến tính năng">
              {featureSlots.map(feature => <a key={feature.id} href={`#${feature.id}`}>
                <Icon name={feature.items[0].icon} />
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
