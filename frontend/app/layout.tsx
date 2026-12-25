import type { Metadata } from "next";
import "./fonts.css";
import "./globals.css";
export const metadata: Metadata = { title: "NutriPlan · Dinh dưỡng theo cách của bạn", description: "Nền tảng dinh dưỡng cá nhân hóa: tính BMI/TDEE, thực đơn 7 ngày, nhật ký ăn uống, đi chợ và trợ lý Greenie dẫn nguồn PDF." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
