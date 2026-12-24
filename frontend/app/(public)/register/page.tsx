import type { Metadata } from "next";
import { AuthRoute } from "../../auth-route";

export const metadata: Metadata = {
  title: "Đăng ký · NutriPlan",
  description: "Tạo tài khoản NutriPlan để lưu hồ sơ dinh dưỡng, thực đơn và hỏi đáp cùng Greenie.",
};

export default function RegisterPage() {
  return <AuthRoute mode="register" />;
}
