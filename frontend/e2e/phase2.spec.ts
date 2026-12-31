import { expect, test } from "@playwright/test";

test("US06 TC05 creates a meal suggestion, shows kcal and restores it on reload", async ({ page }) => {
  let generation = 0;
  let complete = false;
  let overwritten = false;
  let foodLookupAvailable = false;
  const jobId = "00000000-0000-0000-0000-000000000001";
  const planId = "00000000-0000-0000-0000-000000000002";
  const plan = {
    id: planId, date: new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()), targetKcal: 1900, totalKcal: 1875,
    explanation: "Chia đều các bữa.",
    meals: ["BREAKFAST", "LUNCH", "DINNER"].map(slot => ({
      slot, items: [{ recipeId: "recipe", recipeName: "Phở bò đơn giản", servings: 1.5, kcal: 625 }],
    })),
  };
  const saved = { id: "saved-day", day: plan, explanation: plan.explanation };
  const candidate = { id: "candidate-day", day: { ...plan, totalKcal: 1905, meals: plan.meals.map(meal => ({
    ...meal, items: [{ recipeId: "replacement", recipeName: "Cơm với đậu phụ", servings: 2, kcal: 635 }],
  })) }, explanation: "Gợi ý mới." };
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const response = (json: unknown, status = 200) => route.fulfill({ status, json });
    if (path === "/auth/me") return response({ id: "user", displayName: "Người dùng", role: "USER", sessionContext: "session" });
    if (path === "/me/metric-history") return response({
      selected: "WEIGHT",
      points: [72,71.4,71.6,71].map((amount,index) => ({
        metric: "WEIGHT", amount,
        date: new Date(Date.parse(plan.date) - (3-index)*7*86400000).toISOString().slice(0,10),
      })),
    });
    if (path === "/me/checklist") return response({
      date: plan.date, streak: 4, revision: 0,
      settings: { version: 0, activeId: null, reminderTime: "20:00", templates: [] },
      items: ["Uống 1 ly nước sau khi thức dậy","Ăn rau trong một bữa","Chuẩn bị thực đơn ngày mai"]
        .map((label,index) => ({label, done:index < 2})),
    });
    if (path === "/auth/csrf") return response({ headerName: "X-CSRF-TOKEN", token: "csrf" });
    if (path === "/me/profile") return response({
      id: "profile", version: 1, adult: true,
      profile: { goal: "MAINTAIN", activityLevel: "SEDENTARY", weightKg: 70, heightCm: 175 },
      metrics: { targetKcal: 1900, bmi: 23, estimatedBmr: 1580, tdee: 1900, proteinG: 95, fatG: 63, carbohydrateG: 237, waterMl: 2100 },
    });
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
      generation += 1;
      return response({ jobId, status: "QUEUED", startDate: plan.date, dayCount: 1 }, 202);
    }
    if (path === "/meal-plan-jobs/latest" && !generation) return route.fulfill({ status: 204 });
    if (path.startsWith("/meal-plan-jobs/")) {
      return response({ jobId, status: complete ? "SUCCEEDED" : "RUNNING", mealPlanId: complete ? planId : null,
        startDate: plan.date, dayCount: 1 });
    }
    if (path === `/meal-plans/calendar/${plan.date}` && route.request().method() === "PUT") {
      overwritten = route.request().postDataJSON().candidateId === candidate.id && route.request().postDataJSON().overwrite;
      return route.fulfill({ status: 204 });
    }
    if (path === "/meal-plans/calendar") return response(complete ? [{ date: plan.date,
      saved: overwritten ? candidate : saved, candidate: generation > 1 && !overwritten ? candidate : null,
    }] : []);
    if (path === "/meal-plans/latest" && !complete) return route.fulfill({ status: 204 });
    if (path.startsWith("/meal-plans/") && complete) return response(plan);
    return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "Không tìm thấy." } });
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Thực đơn", exact: true }).click();
  await expect(page.getByRole("button", { name: "Điều hướng", exact: true })).toHaveAttribute("aria-expanded", "false");
  const calendar = page.getByRole("region", { name: "Lịch thực đơn" });
  const week = calendar.getByRole("table", { name: "Thực đơn 7 ngày" });
  const dayPicker = calendar.getByRole("group", { name: "Chọn ngày trong tuần" });
  await expect(week).toBeHidden();
  await expect(dayPicker.getByRole("button")).toHaveCount(7);
  await page.getByLabel("Đi đến ngày").fill("2026-12-09");
  const dates = dayPicker.locator("time");
  await expect(dates).toHaveText(["7/12", "8/12", "9/12", "10/12", "11/12", "12/12", "13/12"]);
  await expect(dayPicker.getByRole("button", { name: /9\/12/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "7 ngày tiếp theo" }).click();
  await expect(dates.first()).toHaveText("14/12");
  await page.getByRole("button", { name: "7 ngày trước" }).click();
  await expect(dates.first()).toHaveText("7/12");
  await page.getByRole("button", { name: "Hôm nay", exact: true }).click();
  await page.getByRole("button", { name: "1 ngày", exact: true }).click();
  await page.getByRole("button", { name: "Tạo gợi ý" }).click();
  await expect(page.getByRole("status")).toContainText("Đang");
  complete = true;
  await expect(page.getByRole("heading", { name: "Bữa sáng" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Lịch thực đơn" }).getByText("Có thực đơn", { exact: true })).toBeVisible();
  await expect(page.getByText("Nguyên liệu cần chuẩn bị")).toHaveCount(0);
  await expect(page.getByText("Danh mục món mẫu")).toHaveCount(0);
  await expect(page.getByText("1.875 kcal", { exact: true })).toBeVisible();
  await expect(page.locator(".calendar-totals").getByText("1.900 kcal", { exact: true })).toBeVisible();
  await expect(page.getByText(/không kiểm tra dị ứng/)).toBeVisible();
  await page.getByRole("button", { name: "7 ngày", exact: true }).click();
  await expect(calendar.getByRole("button", { name: /Có thực đơn/ })).toHaveCount(1);
  await expect(calendar.getByRole("button", { name: /Trống/ })).toHaveCount(6);
  await calendar.getByRole("button", { name: /Trống/ }).nth(1).click();
  await expect(page.getByText("Chưa có thực đơn cho ngày này.")).toBeVisible();
  await dayPicker.getByRole("button", { name: /Có thực đơn/ }).click();
  await expect(page.getByRole("heading", { name: "Bữa sáng" })).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width);
    if (width === 360) {
      await expect(week).toBeHidden();
      await expect(dayPicker.getByRole("button")).toHaveCount(7);
      const selectedWeekday = dayPicker.locator('[aria-pressed="true"] .calendar-weekday');
      await expect(selectedWeekday).toHaveCSS("border-radius", "50%");
      await expect(selectedWeekday).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
      await expect(page.getByRole("heading", { name: "Bữa tối" })).toBeVisible();
    } else {
      await expect(week.getByRole("columnheader")).toHaveCount(8);
      await expect(week.getByRole("columnheader").first()).toBeEmpty();
      await expect(week.getByRole("rowheader")).toHaveCount(3);
      const savedCell = week.getByRole("cell", { name: "Phở bò đơn giản" }).first();
      await expect(savedCell).toHaveAttribute("data-status", "saved");
      await expect(savedCell).toHaveCSS("box-shadow", "none");
      const selectedDay = week.locator('button[aria-pressed="true"]');
      await expect(selectedDay).toHaveCSS("outline-style", "none");
      await expect(selectedDay.locator(".calendar-weekday")).toHaveCSS("border-radius", "50%");
      await expect(selectedDay.locator(".calendar-weekday")).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
    await page.screenshot({ path: `test-results/meal-calendar-${width}.png`, fullPage: true });
  }
  await page.reload();
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Thực đơn dự kiến ngày/ })).toBeVisible();
  await expect(page.locator(".overview-meals").getByText("Phở bò đơn giản", { exact: true })).toHaveCount(3);
  await expect(page.locator(".trend-plot button")).toHaveCount(4);
  await expect(page.getByText("4 ngày liên tiếp")).toBeVisible();
  await page.locator(".overview").evaluate(async element => {
    await Promise.all(element.getAnimations({ subtree:true }).map(animation => animation.finished));
  });
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/overview-${width}.png`, fullPage: true });
  }
  await page.getByRole("button", { name: "Chỉ số", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Chỉ số & Hồ sơ dinh dưỡng" })).toBeVisible();
  await expect(page.getByText("175 cm")).toBeVisible();
  await page.screenshot({ path: "test-results/metrics-1440.png", fullPage: true });
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByRole("textbox", { name: "Hỏi Greenie" }).fill("Gợi ý món có đậu phụ");
  await page.getByRole("button", { name: "Mở Greenie" }).click();
  await expect(page.getByRole("textbox", { name: "Câu hỏi" })).toHaveValue("Gợi ý món có đậu phụ");
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await expect(page.locator(".overview .quick-search, .home-screen .page-heading input[type=date]")).toHaveCount(0);
  await page.getByRole("button", { name: "Tra cứu", exact: true }).click();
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
  await page.getByRole("button", { name: "1 ngày", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bữa tối" })).toBeVisible();
  await page.getByRole("button", { name: "Tạo gợi ý mới" }).click();
  const comparison = page.getByRole("dialog", { name: "So sánh thực đơn" });
  await expect(comparison).toBeVisible();
  await expect(comparison.getByText("Phở bò đơn giản", { exact: true })).toHaveCount(3);
  await expect(comparison.getByText("Cơm với đậu phụ", { exact: true })).toHaveCount(3);
  await expect(comparison.getByRole("button", { name: "Dùng gợi ý mới" })).toBeInViewport({ ratio: 1 });
  await comparison.getByRole("button", { name: "Đóng so sánh" }).click();
  await page.getByRole("button", { name: "7 ngày", exact: true }).click();
  await expect(dayPicker.getByRole("button", { name: /Cần xem lại/ })).toHaveAttribute("data-status", "review");
  const compareButton = page.getByRole("button", { name: "So sánh thực đơn" });
  await compareButton.press("Enter");
  await expect(comparison).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(comparison).toHaveCount(0);
  await expect(compareButton).toBeFocused();
  await compareButton.click();
  await page.screenshot({ path: "test-results/meal-comparison-360.png" });
  await comparison.getByRole("button", { name: "Dùng gợi ý mới" }).click();
  await expect(comparison).toHaveCount(0);
  await expect(dayPicker.getByRole("button", { name: /Có thực đơn/ })).toHaveAttribute("data-status", "saved");
  await expect(page.locator(".meal-result").getByText("Cơm với đậu phụ", { exact: true })).toHaveCount(3);
  expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(360);
});

test("replaces a catalog dish and resolves an edit conflict on mobile without a nutrition profile", async ({ page }) => {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
  const rice = { id: "rice", name: "Cơm trắng", kcalPerServing: 200 };
  const egg = { id: "egg", name: "Trứng luộc", kcalPerServing: 80 };
  const menu = (savedId: string, servings: number, recipe = rice) => ({
    date, candidate: null,
    saved: { id: savedId, explanation: "Thực đơn tự lập.", day: {
      date, targetKcal: null, totalKcal: recipe.kcalPerServing * servings,
      meals: [{ slot: "BREAKFAST", items: [{ recipeId: recipe.id, recipeName: recipe.name, servings, kcal: recipe.kcalPerServing * servings }] }],
    } },
  });
  let saved: ReturnType<typeof menu> | undefined;
  let conflict = true;
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const response = (json: unknown, status = 200) => route.fulfill({ status, json });
    if (path === "/auth/me") return response({ id: "user", displayName: "Người dùng", role: "USER", sessionContext: "session" });
    if (path === "/auth/csrf") return response({ headerName: "X-CSRF-TOKEN", token: "csrf" });
    if (path === "/recipes") return response([rice, egg]);
    if (path === "/meal-plans/calendar") return response(saved ? [saved] : []);
    if (path === `/meal-plans/calendar/${date}/manual`) {
      const body = route.request().postDataJSON();
      if (conflict && saved) {
        conflict = false;
        saved = menu("changed", 1);
        return response({ code: "MEAL_PLAN_EDIT_CONFLICT", message: "Thực đơn đã thay đổi." }, 409);
      }
      expect(body).toEqual({ expectedSavedId: saved?.saved.id ?? null, meals: [
        { slot: "BREAKFAST", items: [{ recipeId: saved ? "egg" : "rice", servings: 1.5 }] },
      ] });
      saved = menu("saved", body.meals[0].items[0].servings, saved ? egg : rice);
      return response(saved);
    }
    return route.fulfill({ status: 204 });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app");
  const openCalendar = async () => {
    await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
    await page.getByRole("button", { name: "Thực đơn", exact: true }).click();
  };
  await openCalendar();
  await page.getByRole("button", { name: "Tự lập thực đơn" }).click();
  await page.getByRole("button", { name: "Thêm món vào bữa sáng" }).click();
  await page.getByRole("searchbox", { name: "Tìm món" }).fill("com trang");
  await page.getByRole("button", { name: /Cơm trắng/ }).click();
  const amount = page.getByLabel("Khẩu phần Cơm trắng");
  await amount.fill("1.5");
  await expect(page.locator(".manual-summary")).toContainText("300 kcal");
  await page.screenshot({ path: "test-results/manual-editor-390.png", fullPage: true });
  await page.getByRole("button", { name: "Lưu thực đơn" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu thực đơn");
  await page.reload();
  await openCalendar();
  await page.getByRole("button", { name: "Chỉnh thực đơn" }).click();
  await expect(amount).toHaveValue("1.5");
  await page.getByRole("button", { name: "Đổi món Cơm trắng" }).click();
  await expect(page.getByRole("searchbox", { name: "Chọn món thay cho Cơm trắng" })).toBeFocused();
  await page.getByRole("button", { name: /Trứng luộc/ }).click();
  await expect(amount).toHaveCount(0);
  const replacementAmount = page.getByLabel("Khẩu phần Trứng luộc");
  await expect(replacementAmount).toHaveValue("1.5");
  await expect(page.locator(".manual-summary")).toContainText("120 kcal");
  await page.getByRole("button", { name: "Lưu thực đơn" }).click();
  await expect(page.getByRole("region", { name: "Chỉnh thực đơn" }).getByRole("alert")).toContainText("Thực đơn đã thay đổi");
  await expect(replacementAmount).toHaveValue("1.5");
  await page.getByRole("button", { name: "Xem thực đơn mới nhất" }).click();
  await expect(page.getByText("Bản đang lưu", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Lưu bản chỉnh sửa" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu thực đơn");
  await expect(page.locator(".calendar-totals")).toContainText("120 kcal");
  expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(390);
});
