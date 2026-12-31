import { expect, test, type Page } from "@playwright/test";

async function assertCleanIcons(page: Page) {
  const results = await page.locator(".stitch-icon").evaluateAll(els =>
    els.map(el => ({
      text: (el.textContent ?? "").trim(),
      hasSvg: el.querySelector("svg") !== null,
      shapes: el.querySelectorAll("svg path, svg circle, svg rect, svg line, svg polyline, svg polygon").length,
    }))
  );
  expect(results.length, "Expected Lucide SVG icons on page").toBeGreaterThan(0);
  for (const icon of results) {
    expect(icon.text, `Unexpected raw ligature text inside .stitch-icon: "${icon.text}"`).toBe("");
    expect(icon.hasSvg && icon.shapes > 0, "Expected valid Lucide <svg> inside .stitch-icon").toBe(true);
  }
}

async function assertNoHorizontalOverflow(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(150);
  const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(scrollWidth, `Horizontal overflow at ${width}px (scrollWidth=${scrollWidth})`).toBeLessThanOrEqual(width + 1);
}

test.describe("NutriPlan v2 — Kiểm thử toàn diện 5 tính năng mở rộng", () => {
  test("Public Tools: Trang chủ -> /foods (180 món có ảnh) -> /calculator (người lớn & dưới 18 tuổi)", async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", err => pageErrors.push(err.message));
    page.on("response", res => { if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`); });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/");

    // Header links to public tools exist
    await expect(page.getByRole("link", { name: "Tra cứu thực phẩm" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Tính BMI & TDEE" })).toBeVisible();

    // Navigate to /foods without login
    await page.getByRole("link", { name: "Tra cứu thực phẩm" }).click();
    await expect(page).toHaveURL(/\/foods$/);
    await expect(page.getByRole("heading", { level: 1, name: /Tra cứu thực phẩm Việt Nam/ })).toBeVisible();

    // Wait for catalog results to load and verify images actually load
    const firstResult = page.locator(".catalog-result").first();
    await expect(firstResult).toBeVisible({ timeout: 10_000 });
    expect(await page.locator(".catalog-result").count()).toBeGreaterThanOrEqual(180);

    // Search without diacritics
    await page.getByRole("searchbox", { name: "Tìm thực phẩm" }).fill("pho bo");
    await expect(page.locator(".catalog-result").first()).toContainText(/Phở bò/i);
    await page.locator(".catalog-result").first().click();

    // Detail image loads (naturalWidth > 0)
    const detailImg = page.locator(".catalog-detail-image img");
    await expect(detailImg).toBeVisible();
    await expect.poll(() => detailImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    await assertCleanIcons(page);
    await assertNoHorizontalOverflow(page, 360);
    await assertNoHorizontalOverflow(page, 768);
    await assertNoHorizontalOverflow(page, 1440);

    // Navigate to /calculator
    await page.getByRole("link", { name: "Tính BMI & TDEE" }).click();
    await expect(page).toHaveURL(/\/calculator$/);
    await expect(page.getByRole("heading", { level: 1, name: /Máy tính BMI, BMR & TDEE/ })).toBeVisible();

    // Adult calculation
    await page.getByRole("button", { name: /Tính chỉ số dinh dưỡng/ }).click();
    await expect(page.getByText(/Mức năng lượng mục tiêu mỗi ngày/)).toBeVisible();
    await expect(page.getByText(/Bình thường/)).toBeVisible();

    // Under-18 boundary
    await page.getByLabel("Ngày sinh").fill("2012-01-01");
    await page.getByRole("button", { name: /Tính chỉ số dinh dưỡng/ }).click();
    await expect(page.getByText(/dưới 18 tuổi/)).toBeVisible();

    await assertCleanIcons(page);
    await assertNoHorizontalOverflow(page, 360);
    await assertNoHorizontalOverflow(page, 1440);

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test("User Flow: Đăng ký -> Hồ sơ -> Nhật ký ăn (CRUD + ảnh thật) -> Tổng quan -> Báo cáo -> Đi chợ", async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", err => pageErrors.push(err.message));
    page.on("response", res => { if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`); });

    const uniqueEmail = `e2e-v2-${Date.now()}@example.com`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app");

    // Register a fresh test user so demo data stays clean
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
    await page.getByLabel("Họ và tên").fill("Người dùng E2E");
    await page.getByLabel("Email", { exact: true }).fill(uniqueEmail);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("StrongPass123!");
    await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill("StrongPass123!");
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();

    // First login directs to profile -> save adult profile
    const birthDateInput = page.getByLabel("Ngày sinh");
    await expect(birthDateInput).toBeVisible({ timeout: 10_000 });
    await birthDateInput.fill("1999-06-15");
    await page.getByLabel("Chiều cao (cm)").fill("172");
    await page.getByLabel("Cân nặng (kg)", { exact: true }).fill("68");
    await page.getByRole("button", { name: /Lưu hồ sơ/ }).click();

    // Should land on Dashboard
    await expect(page.getByRole("heading", { name: /Thực nạp trong ngày/ })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("heading", { name: /Thực đơn dự kiến/ })).toBeVisible();

    // Non-admin must NOT see Quản trị or Tài liệu RAG
    await expect(page.getByRole("button", { name: "Quản trị", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Tài liệu RAG", exact: true })).toHaveCount(0);

    // Verify 7-day weekly bar chart stays locked to the same 7 dates when clicking another day
    const barLabelsBefore = await page.locator(".intake-bar-day").allTextContents();
    expect(barLabelsBefore).toHaveLength(7);
    await page.locator(".intake-bar-col").nth(1).click();
    const barLabelsAfter = await page.locator(".intake-bar-day").allTextContents();
    expect(barLabelsAfter).toEqual(barLabelsBefore);
    const selectedDate = await page.getByLabel("Ngày thực đơn").inputValue();
    await expect(page.locator(".intake-bar-col").nth(1)).toHaveAttribute("aria-pressed", "true");
    await assertCleanIcons(page);

    // Navigate to Food Diary via Dashboard button
    await page.getByRole("button", { name: /Ghi nhật ký ăn/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Nhật ký ăn uống" })).toBeVisible();
    await expect(page.getByLabel("Chọn ngày nhật ký")).toHaveValue(selectedDate);
    // The one-day report below covers today, even when the selected weekday is in the past.
    await page.getByRole("button", { name: "Hôm nay", exact: true }).click();
    await assertCleanIcons(page);

    // Verify date-control input is visually hidden (opacity 0 overlay, not shown as duplicate text box)
    const dateInputOpacity = await page.locator(".diary-toolbar .date-control input").evaluate(el => getComputedStyle(el).opacity);
    expect(dateInputOpacity).toBe("0");

    // Search & add a food item with real thumbnail
    await page.getByPlaceholder(/Gõ tên món/).fill("pho bo");
    const firstFoodOption = page.locator(".diary-food-option").first();
    await expect(firstFoodOption).toBeVisible();
    await firstFoodOption.click();
    await expect(page.locator(".diary-selected-card img")).toBeVisible();
    await page.getByLabel("Bữa ăn").selectOption("LUNCH");
    await page.getByLabel("Khẩu phần (gam)").fill("250");
    await page.getByRole("button", { name: "Ghi vào nhật ký" }).click();

    await expect(page.locator(".diary-entry-row")).toHaveCount(1);
    const thumbImg = page.locator(".diary-entry-row img").first();
    await expect(thumbImg).toBeVisible();
    await expect.poll(() => thumbImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

    // Edit quantity inline
    await page.locator(".diary-entry-row").getByRole("button", { name: "Sửa" }).click();
    await page.locator(".diary-edit-box input[type='number']").fill("300");
    await page.locator(".diary-edit-box").getByRole("button", { name: "Lưu" }).click();
    await expect(page.locator(".diary-entry-row")).toContainText("300 g");

    await assertNoHorizontalOverflow(page, 360);
    await assertNoHorizontalOverflow(page, 768);
    await assertNoHorizontalOverflow(page, 1440);

    await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
    await expect(page.locator(".intake-total strong")).toHaveText(/\d/);
    await expect(page.locator('.intake-bar-col[aria-current="date"]')).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Tuần trước", exact: true }).press("Enter");
    await expect(page.locator(".intake-bar-day")).not.toHaveText(barLabelsBefore);
    await page.getByRole("button", { name: "Xem thực nạp hôm nay" }).click();
    await expect(page.locator(".intake-bar-day")).toHaveText(barLabelsBefore);
    // Navigate to Reports
    await page.getByRole("button", { name: "Báo cáo" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Báo cáo dinh dưỡng" })).toBeVisible();
    await expect(page.getByText(/Biểu đồ Calories thực nạp so với mục tiêu/)).toBeVisible();
    await expect(page.getByText(/Cân bằng Đạm – Tinh bột – Chất béo/)).toBeVisible();

    // Switch ranges (1 ngày / 30 ngày / 7 ngày)
    await page.getByRole("button", { name: "1 ngày" }).click();
    await expect(page.locator(".report-bar-col")).toHaveCount(1);
    await page.getByRole("button", { name: "30 ngày" }).click();
    await expect(page.locator(".report-bar-col")).toHaveCount(30);
    await page.getByRole("button", { name: "7 ngày" }).click();
    await expect(page.locator(".report-bar-col")).toHaveCount(7);

    await assertCleanIcons(page);
    await assertNoHorizontalOverflow(page, 360);
    await assertNoHorizontalOverflow(page, 1440);

    // Navigate to Grocery List (defaults to 1 day from today, supports 1/2/3/7 days)
    await page.getByRole("button", { name: "Đi chợ" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Danh sách đi chợ" })).toBeVisible();
    await expect(page.getByText(/Chưa có thực đơn đã lưu/)).toBeVisible();
    await page.getByRole("button", { name: "2 ngày" }).click();
    await page.getByRole("button", { name: "3 ngày" }).click();
    await page.getByRole("button", { name: "7 ngày" }).click();
    await expect(page.getByText(/\/7 ngày đã lưu thực đơn/)).toBeVisible();
    await assertCleanIcons(page);

    // Button "Mở lịch thực đơn" navigates cleanly to Meals screen
    await page.getByRole("button", { name: /Mở lịch thực đơn/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Thực đơn" })).toBeVisible();

    // Browser Back/Forward history across in-app tabs (Tra cứu -> Greenie -> Back -> Tra cứu -> Forward -> Greenie)
    await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
    await expect(page).toHaveURL(/\/app\?tab=catalog$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tra cứu dinh dưỡng" })).toBeVisible();
    await page.getByRole("button", { name: "Greenie", exact: true }).click();
    await expect(page).toHaveURL(/\/app\?tab=chat$/);
    await expect(page.getByRole("heading", { level: 1, name: /Greenie/ })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/app\?tab=catalog$/);
    await expect(page.getByRole("heading", { level: 1, name: "Tra cứu dinh dưỡng" })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/app\?tab=chat$/);
    await expect(page.getByRole("heading", { level: 1, name: /Greenie/ })).toBeVisible();

    // Log out
    await page.getByRole("button", { name: "Đăng xuất" }).click();
    await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test("Admin Flow: Quản trị hệ thống -> Tổng quan, Tài khoản, CRUD Thực phẩm & Tài liệu RAG", async ({ page }) => {
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];
    page.on("pageerror", err => pageErrors.push(err.message));
    page.on("response", res => { if (res.status() >= 500) serverErrors.push(`${res.status()} ${res.url()}`); });

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/app");

    await page.getByLabel("Email", { exact: true }).fill("admin@example.test");
    await page.getByLabel("Mật khẩu", { exact: true }).fill("DemoAdmin123!");
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();

    await expect(page.getByRole("button", { name: "Quản trị", exact: true })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole("button", { name: "Tài liệu RAG", exact: true })).toBeVisible();

    // Open Admin Ops
    await page.getByRole("button", { name: "Quản trị", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Quản trị hệ thống" })).toBeVisible();
    await expect(page.getByText("Tài khoản hoạt động")).toBeVisible();
    await expect(page.getByText("Danh mục thực phẩm tra cứu", { exact: true })).toBeVisible();
    await assertCleanIcons(page);

    // Users tab
    await page.getByRole("button", { name: /Tài khoản \(/ }).click();
    await expect(page.getByText("admin@example.test")).toBeVisible();
    await expect(page.getByText("Không thể tự khóa")).toBeVisible();

    // Foods tab -> Create, Edit, Delete a test item
    await page.getByRole("button", { name: /Thực phẩm \(/ }).click();
    await page.getByRole("button", { name: /Thêm thực phẩm mới/ }).click();
    const foodName = `Món E2E QA ${Date.now()}`;
    await page.getByLabel("Tên thực phẩm").fill(foodName);
    await page.getByLabel("Kcal / 100g").fill("150");
    await page.getByLabel("Protein (g)").fill("20");
    await page.getByLabel("Carb (g)").fill("10");
    await page.getByLabel("Fat (g)").fill("3");
    await page.getByRole("button", { name: "Tạo thực phẩm" }).click();
    await expect(page.getByRole("status")).toContainText(foodName);

    // Filter to find created food, edit it, then delete it cleanly
    await page.getByLabel("Tìm thực phẩm quản trị").fill(foodName);
    const createdRow = page.locator(".admin-row", { hasText: foodName });
    await expect(createdRow).toBeVisible();
    await createdRow.getByRole("button", { name: "Sửa" }).click();
    const updatedName = `${foodName} Đã Sửa`;
    await page.getByLabel("Tên thực phẩm").fill(updatedName);
    await page.getByRole("button", { name: "Lưu thay đổi" }).click();
    await expect(page.getByRole("status")).toContainText(updatedName);

    await page.getByLabel("Tìm thực phẩm quản trị").fill(updatedName);
    const updatedRow = page.locator(".admin-row", { hasText: updatedName });
    await expect(updatedRow).toBeVisible();
    await updatedRow.getByRole("button", { name: "Xóa" }).click();
    await updatedRow.getByRole("button", { name: "Xác nhận xóa" }).click();
    await expect(page.getByRole("status")).toContainText("Đã xóa thực phẩm");

    // Quick link to RAG Documents
    await page.getByRole("button", { name: /Quản lý tài liệu RAG/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Quản lý tài liệu RAG" })).toBeVisible();

    await assertNoHorizontalOverflow(page, 360);
    await assertNoHorizontalOverflow(page, 1440);

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});
