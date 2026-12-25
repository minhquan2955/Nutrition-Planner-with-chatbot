import type { Metadata } from "next";
import { Catalog } from "../catalog";
import { PublicShell } from "../public-shell";

export const metadata: Metadata = {
  title: "Tra cứu 180 thực phẩm Việt Nam · NutriPlan",
  description: "Tra cứu năng lượng (kcal), đạm, tinh bột, chất béo trên 100 g phần ăn được của 180 thực phẩm kèm hình ảnh minh họa.",
};

export default function PublicFoodsPage() {
  return (
    <PublicShell
      active="foods"
      title="Tra cứu 180 thực phẩm Việt Nam"
      description="Tìm nhanh theo tên có dấu hoặc không dấu để xem năng lượng và thành phần dinh dưỡng trên 100 g phần ăn được — không cần đăng nhập."
    >
      <Catalog endpoint="/public/foods" />
    </PublicShell>
  );
}
