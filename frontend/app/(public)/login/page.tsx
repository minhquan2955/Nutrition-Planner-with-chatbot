import type { Metadata } from "next";
import { AuthRoute } from "../../auth-route";

export const metadata: Metadata = {
  title: "Đăng nhập · NutriPlan",
  description: "Đăng nhập vào không gian dinh dưỡng cá nhân NutriPlan.",
};

export default function LoginPage() {
  return <AuthRoute mode="login" />;
}
