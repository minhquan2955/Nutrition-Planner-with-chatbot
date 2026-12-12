import { expect, test } from "@playwright/test";

test("Trang chủ phát video lặp và cho phép điều khiển chuyển động", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");

  const video = page.locator("video");
  await expect(video).toHaveJSProperty("loop", true);
  const pause = page.getByRole("button", { name: "Tạm dừng video nền" });
  await expect(pause).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0.1);

  await pause.click();
  await expect(video).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Phát video nền" }).click();
  await expect(pause).toBeVisible();
});

test("Nút Tính năng cuộn từ phần mở đầu đến danh sách tính năng", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  const section = page.getByRole("region", { name: "Tính năng NutriPlan" });
  await expect(section).not.toBeInViewport();
  await page.getByRole("link", { name: "Tính năng", exact: true }).click();
  await expect(page).toHaveURL(/#tinh-nang$/);
  await expect(section.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(section.getByRole("listitem")).toHaveCount(3);
});

test("Trang chủ trên điện thoại dùng ảnh tĩnh khi giảm chuyển động và mở đăng nhập", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 401, json: {} }));
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dinh dưỡng theo cách của bạn.");
  await expect(page.locator("video")).toHaveJSProperty("paused", true);
  await expect(page.locator("video")).toHaveAttribute("poster", "/landing/motion-poster.webp");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Đến nội dung chính" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  await page.getByRole("link", { name: "Xem tính năng" }).click();
  await expect(page.getByRole("heading", { name: "Tính năng NutriPlan" })).toBeInViewport();

  await page.getByRole("link", { name: "Bắt đầu với NutriPlan" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
});
