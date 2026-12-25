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
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");

  const section = page.getByRole("region", { name: "Tính năng NutriPlan" });
  await expect(section).not.toBeInViewport();
  await page.getByRole("link", { name: "Tính năng", exact: true }).click();
  await expect(page).toHaveURL(/#tinh-nang$/);
  await expect(section.getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(section.getByRole("listitem")).toHaveCount(3);
  await expect(section.locator("img")).toHaveCount(6);
  await expect.poll(() => section.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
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
  const features = page.getByRole("region", { name: "Tính năng NutriPlan" });
  await expect(features.locator("[data-preview-visible]").first()).toBeVisible();
  expect(await features.evaluate(section => section.getAnimations({ subtree: true }).length)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.getByRole("link", { name: "Bắt đầu với NutriPlan" }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
});

test("Tag và menu cuộn đến các mục trên cùng một landing page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");

  await expect(page.getByText("Xem chỉ số ước tính, nhận gợi ý thực đơn một ngày và hỏi chatbot có dẫn nguồn PDF.", { exact: true })).toHaveCount(0);
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "vi_VN");
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary");

  const tags = page.getByRole("navigation", { name: "Đi nhanh đến tính năng" });
  await expect(tags.getByRole("link")).toHaveCount(3);
  await tags.getByRole("link", { name: "Greenie & Tra cứu" }).click();
  await expect(page).toHaveURL(/#chatbot-pdf$/);
  await expect(page.getByRole("heading", { name: "Greenie trả lời có dẫn nguồn" })).toBeInViewport();

  const navigation = page.getByRole("navigation", { name: "Điều hướng chính" });
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  for (const { id, label, title } of [
    { id: "huong-dan", label: "Hướng dẫn", title: "Hướng dẫn sử dụng" },
    { id: "cau-hoi-thuong-gap", label: "Câu hỏi thường gặp", title: "Câu hỏi thường gặp" },
  ]) {
    const link = navigation.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", `#${id}`);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`/#${id}$`));
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeInViewport();
  }
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await navigation.getByRole("link", { name: "Tính năng", exact: true }).click();
  await expect(page).toHaveURL(/\/#tinh-nang$/);
  await expect(page.getByRole("heading", { name: "Tính năng NutriPlan" })).toBeInViewport();
});

test("Các URL giới thiệu cũ chuyển đến đúng mục trên landing page", async ({ page }) => {
  await page.goto("/gioi-thieu");
  await expect(page).toHaveURL(/#tinh-nang$/);
  await expect(page.locator("#tinh-nang + #huong-dan")).toHaveCount(1);
  for (const id of ["huong-dan", "cau-hoi-thuong-gap"]) {
    await page.goto(`/${id}`);
    await expect(page).toHaveURL(new RegExp(`/#${id}$`));
    await expect(page.locator(`#${id} > h2`)).toBeInViewport();
  }
});
