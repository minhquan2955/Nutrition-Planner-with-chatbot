import { expect, test } from "@playwright/test";

test("US01_US02_US04: đăng ký, hồ sơ, chỉ số, tải lại, đổi mật khẩu", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/app");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await page.getByLabel("Họ và tên").fill("Người dùng kiểm thử");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("SecurePassword1!");
  await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill("SecurePassword1!");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hồ sơ dinh dưỡng" })).toBeVisible();
  await page.getByLabel("Ngày sinh").fill("1996-01-01");
  await page.getByLabel("Chiều cao (cm)").fill("175");
  await page.getByLabel("Cân nặng (kg)").fill("70");
  for (const heading of ["Thói quen ăn uống", "Điều kiện cá nhân hóa"]) {
    await expect(page.getByRole("heading", { name: heading })).toHaveCount(0);
  }
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByRole("button", { name: "Lưu hồ sơ và tính chỉ số" }).click();
  await expect(page.getByRole("heading", { name: "Chỉ số cơ bản" })).toBeVisible();
  await expect(page.getByTestId("metric-bmi")).toContainText("22,86");
  await expect(page.getByText("Bạn chưa ghi cân nặng hôm nay.")).toBeVisible();
  const metric = page.getByLabel("Chỉ số theo dõi");
  await metric.selectOption("WATER");
  const amount = page.getByLabel("Lượng nước uống (ml)");
  const day = page.getByLabel("Ngày ghi", { exact: true });
  const today = await day.inputValue();
  const yesterday = new Date(Date.parse(today) - 86400000).toISOString().slice(0,10);
  await day.fill(yesterday);
  await amount.fill("1400");
  await page.getByRole("button", { name:"Ghi lại" }).click();
  await expect(page.getByText(/1\.400 ml/)).toBeVisible();
  await expect(page.getByText("Bạn chưa ghi lượng nước uống hôm nay.")).toBeVisible();
  await day.fill(today);
  await amount.fill("1700");
  await page.getByRole("button", { name:"Ghi lại" }).click();
  await expect(page.getByText("Đã ghi lượng nước uống hôm nay.")).toBeVisible();
  await expect(page.locator(".trend-plot button")).toHaveCount(2);
  await amount.fill("1800");
  await page.getByRole("button", { name:"Cập nhật", exact:true }).click();
  await expect(page.getByText(/1\.800 ml/)).toBeVisible();
  await page.getByRole("button", { name:/Thêm mục/ }).click();
  await page.getByLabel("Việc cần làm").fill("Đi bộ");
  await page.getByRole("button", { name:"Thêm", exact:true }).click();
  await page.getByLabel("Đi bộ").check();
  await expect(page.getByText("1/4 mục")).toBeVisible();
  await expect(page.getByLabel("Đi bộ")).toBeEnabled();
  await page.reload();
  await expect(metric).toHaveValue("WATER");
  await expect(amount).toHaveValue("1800");
  await expect(page.getByLabel("Đi bộ")).toBeChecked();
  await page.getByLabel("Khoảng thời gian").selectOption("7");
  await page.locator(".trend-plot button").first().press("Enter");
  await expect(day).toHaveValue(yesterday);
  await expect(amount).toHaveValue("1400");
  await page.getByRole("button", { name:"Hôm nay", exact:true }).click();
  await expect(amount).toHaveValue("1800");
  await expect(page.locator(".trend-plot")).toHaveCSS("animation-name","traceTrend");
  await page.emulateMedia({ reducedMotion:"reduce" });
  await expect(page.locator(".trend-plot")).toHaveCSS("animation-name","none");
  for (const width of [320,390,820,1024,1121,1536]) {
    await page.setViewportSize({ width, height:960 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  const accountMenu = page.getByRole("button", { name: /^Tài khoản của / });
  const accountSection = (name: string) => page.getByRole("navigation", { name: "Menu tài khoản" }).getByRole("button", { name, exact: true });
  await accountMenu.hover();
  await expect(accountSection("Hồ sơ")).toBeVisible();
  await expect(accountSection("Tài khoản")).toBeVisible();
  await accountMenu.focus();
  await page.keyboard.press("Escape");
  await expect(accountMenu).toHaveAttribute("aria-expanded", "false");
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/dashboard-${width}.png`, fullPage: true });
    await accountMenu.click();
    await accountSection("Hồ sơ").click();
    await expect(page.getByRole("heading", { name: "Tài khoản", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hồ sơ dinh dưỡng" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Thông tin tài khoản" })).toContainText(email);
    await expect(page.getByRole("region", { name: "Thông tin tài khoản" })).toContainText("01/01/1996");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/profile-${width}.png`, fullPage: true });
    await accountMenu.click();
    await accountSection("Tài khoản").click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (width <= 768) await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
    await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  }
  await page.reload();
  await expect(page.getByTestId("metric-bmi")).toContainText("22,86");
  await accountMenu.click();
  await accountSection("Tài khoản").click();
  await page.getByLabel("Tên hiển thị").fill("Tên hiển thị mới");
  await page.getByLabel("Ngày sinh").fill("1995-02-03");
  await page.getByRole("button", { name: "Lưu thông tin tài khoản" }).click();
  await expect(accountMenu).toHaveAccessibleName("Tài khoản của Tên hiển thị mới");
  await page.getByLabel("Mật khẩu hiện tại").fill("SecurePassword1!");
  await page.getByLabel("Mật khẩu mới", { exact: true }).fill("ChangedPassword2!");
  await page.getByLabel("Nhập lại mật khẩu mới").fill("ChangedPassword2!");
  await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("ChangedPassword2!");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByTestId("metric-bmi")).toContainText("22,86");
  await expect(accountMenu).toHaveAccessibleName("Tài khoản của Tên hiển thị mới");
  await accountMenu.click();
  await accountSection("Hồ sơ").click();
  await expect(page.getByLabel("Ngày sinh")).toHaveValue("1995-02-03");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Xóa hồ sơ hiện tại" }).click();
  await expect(page.getByRole("status")).toContainText("Đã xóa hồ sơ hiện tại.");
  await page.reload();
  await expect(page.getByLabel("Cân nặng (kg)")).toBeEmpty();
  await page.getByRole("button", { name: "Đăng xuất", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
});

for (const width of [360, 768, 1440]) {
  test(`NFR08: hiển thị ở ${width}px và dùng bàn phím`, async ({ page }) => {
    await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 401, json: {} }));
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByLabel("Email", { exact: true }).focus();
    await page.keyboard.press("Tab");
    await expect(page.getByLabel("Mật khẩu", { exact: true })).toBeFocused();
    await page.screenshot({ path: `test-results/auth-${width}.png`, fullPage: true });
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Đăng ký tài khoản" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/signup-${width}.png`, fullPage: true });
  });
}

test("US01: kiểm tra xác nhận mật khẩu trước khi gửi đăng ký", async ({ page }) => {
  let registrationRequests = 0;
  await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/v1/auth/register", route => {
    registrationRequests++;
    return route.fulfill({ status: 500, json: {} });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await page.getByLabel("Họ và tên").fill("Người dùng kiểm thử");
  await page.getByLabel("Email", { exact: true }).fill("ui@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("SecurePassword1!");
  const confirmation = page.getByLabel("Xác nhận mật khẩu", { exact: true });
  await confirmation.fill("SecurePassword2!");
  await page.getByRole("button", { name: "Hiện xác nhận mật khẩu" }).click();
  await expect(confirmation).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(confirmation).toBeFocused();
  await expect(confirmation).toHaveAccessibleDescription("Mật khẩu nhập lại chưa khớp.");
  expect(registrationRequests).toBe(0);
});

test("FR02_TC02: form cũ bị chặn khi cookie đổi tài khoản", async ({ page }) => {
  const suffix = Date.now();
  await page.goto("/app");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await page.getByLabel("Họ và tên").fill("Tài khoản A");
  await page.getByLabel("Email", { exact: true }).fill(`stale-a-${suffix}@example.com`);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("SecurePassword1!");
  await page.getByLabel("Xác nhận mật khẩu", { exact: true }).fill("SecurePassword1!");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Hồ sơ dinh dưỡng" })).toBeVisible();
  await page.getByLabel("Ngày sinh").fill("1996-01-01");
  await page.getByLabel("Chiều cao (cm)").fill("175");
  await page.getByLabel("Cân nặng (kg)").fill("70");
  // Simulate another tab replacing the shared cookie, even without its storage notification.
  async function csrfHeaders() {
    const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
    return { [csrf.headerName]: csrf.token };
  }
  const credentials = { email: `stale-b-${suffix}@example.com`, password: "SecurePassword1!" };
  expect((await page.request.post("/api/v1/auth/register", { headers: await csrfHeaders(), data: { ...credentials, displayName: "Tài khoản B" } })).status()).toBe(201);
  expect((await page.request.post("/api/v1/auth/login", { headers: await csrfHeaders(), data: credentials })).status()).toBe(200);
  await page.getByRole("button", { name: "Lưu hồ sơ và tính chỉ số" }).click();
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
  expect((await page.request.get("/api/v1/me/profile")).status()).toBe(404);
});
