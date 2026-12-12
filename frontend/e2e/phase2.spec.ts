import { expect, test } from "@playwright/test";

test("US06 TC05 creates a meal suggestion, shows kcal and restores it on reload", async ({ page }) => {
  let started = false;
  let complete = false;
  let foodLookupAvailable = false;
  const jobId = "00000000-0000-0000-0000-000000000001";
  const planId = "00000000-0000-0000-0000-000000000002";
  const plan = {
    id: planId, date: "2026-11-21", targetKcal: 1900, totalKcal: 1875,
    explanation: "Chia đều các bữa.",
    meals: ["BREAKFAST", "LUNCH", "DINNER"].map(slot => ({
      slot, items: [{ recipeId: "recipe", recipeName: "Phở bò đơn giản", servings: 1.5, kcal: 625 }],
    })),
  };
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const response = (json: unknown, status = 200) => route.fulfill({ status, json });
    if (path === "/auth/me") return response({ id: "user", displayName: "Người dùng", role: "USER", sessionContext: "session" });
    if (path === "/auth/csrf") return response({ headerName: "X-CSRF-TOKEN", token: "csrf" });
    if (path === "/me/profile") return response({
      id: "profile", version: 1, adult: true,
      profile: { goal: "MAINTAIN", activityLevel: "SEDENTARY", weightKg: 70, heightCm: 175 },
      metrics: { targetKcal: 1900, bmi: 23, estimatedBmr: 1580, tdee: 1900, proteinG: 95, fatG: 63, carbohydrateG: 237, waterMl: 2100 },
    });
    if (path === "/recipes") return response([{
      id: "recipe", name: "Phở bò đơn giản", kcalPerServing: 416.7, ingredients: [],
    }]);
    if (path === "/food-lookup") {
      if (!foodLookupAvailable) return response({ message: "Không thể tải thực phẩm." }, 503);
      return response([
        { id: "bananas", name: "Chuối", preparationState: null,
          kcalPer100g: 89, proteinPer100g: 1.09, fatPer100g: 0.33, carbohydratePer100g: 22.84 },
        { id: "tofu", name: "Đậu phụ", preparationState: "Tươi",
          kcalPer100g: 76, proteinPer100g: 8.08, fatPer100g: null, carbohydratePer100g: 0 },
      ]);
    }
    if (path === "/meal-plan-jobs" && route.request().method() === "POST") {
      started = true;
      return response({ jobId, status: "QUEUED" }, 202);
    }
    if (path === "/meal-plan-jobs/latest" && !started) return route.fulfill({ status: 204 });
    if (path.startsWith("/meal-plan-jobs/")) {
      return response({ jobId, status: complete ? "SUCCEEDED" : "RUNNING", mealPlanId: complete ? planId : null });
    }
    if (path === "/meal-plans/latest" && !complete) return route.fulfill({ status: 204 });
    if (path.startsWith("/meal-plans/") && complete) return response(plan);
    return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "Không tìm thấy." } });
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Thực đơn", exact: true }).click();
  await expect(page.getByRole("button", { name: "Điều hướng", exact: true })).toHaveAttribute("aria-expanded", "false");
  await page.getByRole("button", { name: "Tạo gợi ý" }).click();
  await expect(page.getByRole("status")).toContainText("Đang");
  complete = true;
  await expect(page.getByRole("heading", { name: "Bữa sáng" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Tuần của thực đơn" })).toBeVisible();
  await expect(page.getByRole("img", { name: "Chưa có ảnh món ăn" })).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Nguyên liệu cần chuẩn bị" })).toBeVisible();
  await expect(page.getByText("1.875 kcal", { exact: true })).toBeVisible();
  await expect(page.getByText("1.900 kcal", { exact: true })).toBeVisible();
  await expect(page.getByText(/không kiểm tra dị ứng/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Thực đơn một ngày" })).toBeVisible();
  await expect(page.locator(".overview-meals").getByText("Phở bò đơn giản", { exact: true })).toHaveCount(3);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/overview-${width}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Chỉ số", exact: true }).click();
  await expect(page.getByRole("heading", { name: "BMI & TDEE" })).toBeVisible();
  await expect(page.getByText("175 cm")).toBeVisible();
  await page.screenshot({ path: "test-results/metrics-1440.png", fullPage: true });
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByRole("textbox", { name: "Hỏi NutriPlan AI" }).fill("Gợi ý món có đậu phụ");
  await page.getByRole("button", { name: "Mở Chatbot" }).click();
  await expect(page.getByRole("textbox", { name: "Câu hỏi" })).toHaveValue("Gợi ý món có đậu phụ");
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByRole("button", { name: "Tra cứu chi tiết" }).click();
  await expect(page.getByRole("region", { name: "Kết quả tra cứu" }).getByRole("alert")).toContainText("Không thể tải thực phẩm.");
  foodLookupAvailable = true;
  await page.getByRole("button", { name: "Tải lại danh mục" }).click();
  const details = page.getByRole("region", { name: "Chi tiết thực phẩm" });
  await expect(details.getByRole("heading", { name: "Chuối" })).toBeVisible();
  await page.getByRole("button", { name: /Đậu phụ/ }).press("Enter");
  await expect(details.getByRole("heading", { name: "Đậu phụ" })).toBeVisible();
  await expect(details.getByText("Tươi", { exact: true })).toBeVisible();
  await expect(details.getByText("Trong 100 g phần ăn được")).toBeVisible();
  for (const value of ["76 kcal", "8,08 g", "Chưa có dữ liệu", "0 g"]) {
    await expect(details.getByText(value, { exact: true })).toBeVisible();
  }
  await page.screenshot({ path: "test-results/catalog-1440.png", fullPage: true });
  const search = page.getByRole("searchbox", { name: "Tìm thực phẩm" });
  await search.fill("không có");
  await expect(page.getByText("Không tìm thấy thực phẩm phù hợp.")).toBeVisible();
  await search.fill("dau phu");
  await expect(details.getByRole("heading", { name: "Đậu phụ" })).toBeVisible();
  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Thực đơn", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bữa tối" })).toBeVisible();
  expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(360);
});
