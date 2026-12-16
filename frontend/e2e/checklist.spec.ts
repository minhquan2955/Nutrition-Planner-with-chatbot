import { expect, test } from "@playwright/test";

test.use({ channel: "chromium" });

test("US10: nhắc checklist chưa hoàn thành lúc 20:00 giờ Việt Nam", async ({ page, context, baseURL }) => {
  const date = "2026-12-16";
  const id = "00000000-0000-0000-0000-000000000001";
  await context.grantPermissions(["notifications"], { origin: baseURL });
  await page.clock.install({ time: new Date(`${date}T19:59:40+07:00`) });
  await page.route("**/api/v1/auth/me", route => route.fulfill({
    json: { id: "checklist-user", displayName: "Người dùng kiểm thử", role: "USER", sessionContext: "session" },
  }));
  await page.route("**/api/v1/me/profile", route => route.fulfill({ status: 404, json: {} }));
  await page.route("**/api/v1/me/checklist", route => route.fulfill({
    json: {
      date, items: [{ label: "Đi bộ", done: false }], streak: 0, revision: 0,
      settings: { version: 0, activeId: id, reminderTime: "20:00", templates: [{ id, name: "Hằng ngày", tasks: ["Đi bộ"] }] },
    },
  }));

  const loaded = page.waitForResponse("**/api/v1/me/checklist");
  await page.goto("/app");
  await loaded;
  await expect(page.getByRole("heading", { name: "Hồ sơ dinh dưỡng" })).toBeVisible();
  const notifications = () => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    return registration?.active ? (await registration.getNotifications()).map(item => item.title) : [];
  });
  expect(await notifications()).toEqual([]);
  await page.clock.fastForward(21_000);
  await expect.poll(notifications).toEqual(["Hoàn thành checklist hôm nay"]);
});
