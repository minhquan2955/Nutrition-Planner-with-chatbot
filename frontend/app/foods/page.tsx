import type { Metadata } from "next";
import { Catalog } from "../catalog";
import { PublicShell } from "../public-shell";

export const metadata: Metadata = {
  title: "Tra cứu thực phẩm Việt Nam · NutriPlan",
  description: "Tra cứu năng lượng (kcal), đạm, tinh bột, chất béo trên 100 g phần ăn được của thực phẩm Việt Nam kèm hình ảnh thực tế.",
};

export default function PublicFoodsPage() {
  return (
    <PublicShell
      active="foods"
      title="Tra cứu thực phẩm Việt Nam"
      description="Tìm nhanh theo tên có dấu hoặc không dấu để xem năng lượng và thành phần dinh dưỡng trên 100 g phần ăn được — không cần đăng nhập."
    >
      <Catalog endpoint="/public/foods" />
    </PublicShell>
  );
}
