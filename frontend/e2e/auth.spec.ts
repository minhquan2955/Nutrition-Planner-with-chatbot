import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/me", route => route.fulfill({ status: 401, json: {} }));
});

test("NFR-08: hai chế độ xác thực vừa màn hình và tôn trọng giảm chuyển động", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/app");

    const heading = page.getByRole("heading", { level: 1 });
    const main = page.getByRole("main");
    await expect(heading).toHaveText("Đăng nhập");
    await expect(page.getByText("Email", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.getByRole("button", { name: "Đăng ký", exact: true }).press("Enter");
    await expect(heading).toHaveText("Đăng ký tài khoản");
    await expect(heading).toBeFocused();
    await expect(page.getByLabel("Xác nhận mật khẩu", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    expect(await main.evaluate(element => element.getAnimations({ subtree: true }).length)).toBe(0);
  }

  await page.getByRole("button", { name: "Đăng nhập", exact: true }).press("Enter");
  await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeFocused();
  await page.getByRole("link", { name: "Trang chủ", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("FR-01: biểu mẫu đăng ký kiểm tra mật khẩu rồi đăng nhập", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.route("**/api/v1/auth/csrf", route => route.fulfill({ json: { headerName: "X-CSRF-TOKEN", token: "test" } }));
  const account = { id: "test", email: "nutriplan@example.com", displayName: "Người dùng kiểm thử", role: "USER" };
  const passwordValue = "SecurePassword1!";
  const calls: string[] = [];
  await page.route("**/api/v1/auth/register", route => {
    calls.push("register");
    expect(route.request().postDataJSON()).toEqual({ email: account.email, password: passwordValue, displayName: account.displayName });
    return route.fulfill({ status: 201, json: account });
  });
  await page.route("**/api/v1/auth/login", route => {
    calls.push("login");
    expect(route.request().postDataJSON()).toEqual({ email: account.email, password: passwordValue });
    return route.fulfill({ json: { ...account, sessionContext: "test" } });
  });
  await page.route("**/api/v1/me/profile", route => route.fulfill({ status: 404, json: {} }));

  await page.goto("/app");
  await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
  await page.getByLabel("Họ và tên").fill(account.displayName);
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  const password = page.getByLabel("Mật khẩu", { exact: true });
  const confirm = page.getByLabel("Xác nhận mật khẩu", { exact: true });
  await password.fill(passwordValue);
  await page.getByRole("button", { name: "Hiện mật khẩu", exact: true }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hiện mật khẩu", exact: true }).click();
  await expect(password).toHaveAttribute("type", "password");
  await confirm.fill("DifferentPassword1!");
  const submit = page.getByRole("button", { name: "Đăng ký", exact: true });
  await submit.click();
  await expect(confirm).toBeFocused();
  await expect(confirm).toHaveAccessibleDescription("Mật khẩu nhập lại chưa khớp.");
  expect(calls).toEqual([]);

  await confirm.fill(passwordValue);
  await submit.click();
  await expect(page.getByRole("heading", { name: "Hồ sơ dinh dưỡng" })).toBeVisible();
  expect(calls).toEqual(["register", "login"]);
});
