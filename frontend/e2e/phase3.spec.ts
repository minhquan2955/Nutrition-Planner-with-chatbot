import { expect, test, type Page, type Route } from "@playwright/test";

async function mockApi(page: Page, role: "USER" | "ADMIN", handle: (route: Route, path: string) => Promise<void>) {
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    if (path === "/auth/me") {
      return route.fulfill({ json: { id: role, email: "demo@example.com", displayName: "Tài khoản mẫu", role, sessionContext: "session" } });
    }
    if (path === "/auth/csrf") return route.fulfill({ json: { headerName: "X-CSRF-TOKEN", token: "csrf" } });
    if (path === "/me/profile") return route.fulfill({ status: 404, json: { code: "NOT_FOUND", message: "Chưa có hồ sơ." } });
    if (["POST", "PUT"].includes(route.request().method())) {
      expect(route.request().headers()).toMatchObject({ "x-csrf-token": "csrf", "x-session-context": "session" });
    }
    return handle(route, path);
  });
}

test("US07 TC-11 TC-14 TC-15 retries a question and restores the source title without a PDF link", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(crypto, "randomUUID", { value: undefined }));
  const summary = { id: "conversation", title: "Hội thoại mới", createdAt: "2026-11-25T09:00:00Z" };
  const source = { title: "<img src=x>" };
  const messages = [
    { id: "question", role: "USER", content: "Gạo nếp cái có gì?", createdAt: summary.createdAt, sources: [] },
    { id: "answer", role: "ASSISTANT", content: "Có trong <b>bảng thành phần</b>.", createdAt: summary.createdAt, sources: [source] },
  ];
  let created = false;
  let attempts = 0;
  let requestId: string;
  let releaseCreation = () => {};
  const creationGate = new Promise<void>(resolve => { releaseCreation = resolve; });
  await mockApi(page, "USER", async (route, path) => {
    if (path === "/conversations" && route.request().method() === "POST") {
      await creationGate;
      created = true;
      return route.fulfill({ status: 201, json: summary });
    }
    if (path === "/conversations") return route.fulfill({ json: created ? [summary] : [] });
    if (path === "/conversations/conversation") return route.fulfill({ json: { ...summary, messages: attempts === 2 ? messages : [] } });
    if (path === "/conversations/conversation/messages") {
      const submitted = route.request().postDataJSON();
      expect(submitted).toEqual({ content: "Gạo nếp cái có gì?", requestId: expect.any(String) });
      expect(submitted.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      if (attempts === 0) requestId = submitted.requestId;
      else expect(submitted.requestId).toBe(requestId);
      if (++attempts === 1) return route.fulfill({ status: 504, json: { code: "CHAT_TIMEOUT", message: "Đã hết thời gian trả lời." } });
      return route.fulfill({ json: { ...summary, messages } });
    }
    return route.fulfill({ status: 404 });
  });

  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Greenie", exact: true }).click();
  await expect(page.getByRole("button", { name: "Tài liệu RAG" })).toHaveCount(0);
  const composer = page.getByRole("textbox", { name: "Câu hỏi", exact: true });
  await composer.fill("Gạo nếp cái có gì?");
  await composer.press("Shift+Enter");
  await expect(composer).toHaveValue("Gạo nếp cái có gì?\n");
  await composer.dispatchEvent("keydown", { key: "Enter", isComposing: true, cancelable: true });
  await expect(composer).toHaveValue("Gạo nếp cái có gì?\n");
  await composer.press("Enter");
  const questionBubble = page.getByRole("log").getByText("Gạo nếp cái có gì?", { exact: true });
  try {
    await expect(questionBubble).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Câu hỏi", exact: true })).toHaveValue("");
  } finally {
    releaseCreation();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Đã hết thời gian trả lời.");
  await expect(composer).toHaveValue("Gạo nếp cái có gì?\n");
  await page.getByRole("button", { name: "Thử gửi lại" }).press("Enter");
  await expect(page.getByText("Có trong <b>bảng thành phần</b>.", { exact: true })).toBeVisible();
  await expect(questionBubble).toHaveCount(1);
  await expect(page.getByText("<img src=x>", { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Nguồn trích dẫn" }).getByRole("link")).toHaveCount(0);
  expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(360);

  await page.reload();
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Greenie", exact: true }).click();
  await page.getByRole("button", { name: /Hội thoại mới/ }).click();
  await expect(questionBubble).toHaveCount(1);
  await expect(page.getByRole("list", { name: "Nguồn trích dẫn" })).toHaveText("<img src=x>");
  await expect(page.getByRole("link", { name: /Mở PDF/ })).toHaveCount(0);
});

test("Greenie reveals catalog provenance below the message on hover and keyboard activation", async ({ page }) => {
  const summary = { id: "catalog", title: "Khẩu phần cơm", createdAt: "2026-11-25T09:00:00Z" };
  const catalogSource = "danh mục thực đơn NutriPlan · USDA SR28 (2015), Cereal Grains and Pasta, NDB 20045/20037, PDF pages 325/277.";
  await mockApi(page, "USER", async (route, path) => {
    if (path === "/conversations") return route.fulfill({ json: [summary] });
    if (path === "/conversations/catalog") return route.fulfill({ json: { ...summary, messages: [{
      id: "rice", role: "ASSISTANT", content: "Một khẩu phần là 150 g.", createdAt: summary.createdAt, sources: [], catalogSource,
    }] } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/app?tab=chat");
  await page.getByRole("button", { name: /Khẩu phần cơm/ }).click();
  const answer = page.getByRole("article").filter({ hasText: "Một khẩu phần là 150 g." });
  const trigger = answer.getByRole("button", { name: "Nguồn", exact: true });
  const source = answer.getByText(catalogSource, { exact: true });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(source).toBeHidden();
  await trigger.hover();
  await expect(source).toBeVisible();
  await answer.getByText("Một khẩu phần là 150 g.").hover();
  await expect(source).toBeHidden();
  await trigger.focus();
  await trigger.press("Enter");
  await expect(source).toBeVisible();
  await trigger.press("Escape");
  await expect(source).toBeHidden();
});

test("US07 shows a cited answer alongside its seven-day plan and restores both", async ({ page }) => {
  const summary = { id: "weekly-chat", title: "Thực đơn tuần", createdAt: "2026-12-06T09:00:00Z" };
  const source = { title: "Bảng thành phần" };
  const messages = [{ id: "answer", role: "ASSISTANT", createdAt: summary.createdAt, content: "Bánh phở có 143 kcal trên 100 g.",
    sources: [source], mealAction: { kind: "CREATED", jobId: "weekly-job" } }];
  const days = Array.from({ length: 7 }, (_, index) => ({ date: `2026-12-${String(index + 6).padStart(2, "0")}`,
    totalKcal: 1800, targetKcal: 1900, meals: [{ slot: "BREAKFAST", items: [{ recipeId: "recipe", recipeName: "Phở bò", servings: 1, kcal: 400 }] }] }));
  let sent = false;
  let finished = false;
  await mockApi(page, "USER", async (route, path) => {
    if (path === "/conversations") return route.fulfill({ json: [summary] });
    if (path === "/conversations/weekly-chat") return route.fulfill({ json: { ...summary, messages: sent ? messages : [] } });
    if (path.endsWith("/weekly-chat/messages")) {
      sent = true;
      return route.fulfill({ json: { ...summary, messages } });
    }
    if (path === "/meal-plan-jobs/weekly-job") return route.fulfill({ json: { jobId: "weekly-job",
      status: finished ? "SUCCEEDED" : "RUNNING", mealPlanId: finished ? "week" : null } });
    if (path === "/meal-plans/week" || path === "/meal-plans/latest") return route.fulfill({ json: {
      id: "week", date: days[0].date, totalKcal: null, targetKcal: 1900, meals: [], explanation: "Ba bữa mỗi ngày", days,
    } });
    return route.fulfill({ status: 404 });
  });
  async function openChat() {
    await page.getByRole("button", { name: "Greenie", exact: true }).click();
    await page.getByRole("button", { name: /Thực đơn tuần/ }).click();
  }
  await page.goto("/app");
  await openChat();
  await page.getByRole("textbox", { name: "Câu hỏi", exact: true }).fill("Tạo thực đơn bảy ngày và cho biết kcal của bánh phở");
  await page.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect(page.getByRole("list", { name: "Nguồn trích dẫn" })).toHaveText("Bảng thành phần");
  await expect(page.getByText("Đang tạo gợi ý…", { exact: true })).toBeVisible();
  finished = true;
  await expect(page.locator(".weekly-plan details")).toHaveCount(7);
  await page.reload();
  await openChat();
  await expect(page.locator(".weekly-plan details")).toHaveCount(7);
  await expect(page.getByRole("list", { name: "Nguồn trích dẫn" })).toHaveText("Bảng thành phần");
  await page.getByRole("button", { name: "Tổng quan", exact: true }).click();
  await page.getByLabel("Ngày thực đơn").fill("2026-12-06");
  await expect(page.getByRole("heading", { name: "Thực đơn dự kiến ngày 06/12/2026" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Mở lịch · 7 ngày đã lưu/ })).toBeVisible();
  await expect(page.getByText("Phở bò", { exact: true })).toBeVisible();
});

for (const accept of [true, false]) {
  test(`decides a one-day meal proposal in its chat reply (accept=${accept})`, async ({ page }) => {
    const summary = { id: "meal-chat", title: "Gợi ý một ngày", createdAt: "2026-12-25T09:00:00Z" };
    const messages = [{ id: "answer", role: "ASSISTANT", content: "Đã gửi yêu cầu tạo gợi ý thực đơn.",
      createdAt: summary.createdAt, sources: [], mealAction: { kind: "CREATED", jobId: "job" } }];
    const day = { date: "2026-12-25", totalKcal: 400, targetKcal: 1900,
      meals: [{ slot: "BREAKFAST", items: [{ recipeId: "recipe", recipeName: "Phở bò", servings: 1, kcal: 400 }] }] };
    let chatDecision = "PENDING";
    let savedId = "saved";
    await mockApi(page, "USER", async (route, path) => {
      if (path === "/conversations") return route.fulfill({ json: [summary] });
      if (path === "/conversations/meal-chat") return route.fulfill({ json: { ...summary, messages } });
      if (path === "/meal-plan-jobs/job") return route.fulfill({ json: {
        jobId: "job", status: "SUCCEEDED", mealPlanId: "proposal", dayCount: 1, startDate: day.date, chatDecision,
      } });
      if (path === "/meal-plans/proposal") {
        return route.fulfill({ json: { ...day, id: "proposal", explanation: "Gợi ý từ Greenie" } });
      }
      if (path === "/meal-plans/calendar") {
        return route.fulfill({ json: [{ date: day.date, saved: { id: savedId, day, explanation: "" }, candidate: null }] });
      }
      if (path === "/meal-plan-jobs/job/chat-decision") {
        expect(route.request().method()).toBe("PUT");
        expect(route.request().postDataJSON()).toEqual({ accept, expectedSavedId: savedId });
        if (accept && savedId === "saved") {
          savedId = "updated";
          return route.fulfill({ status: 409, json: { code: "MEAL_PLAN_EDIT_CONFLICT", message: "Thực đơn đã thay đổi." } });
        }
        chatDecision = accept ? "ACCEPTED" : "REJECTED";
        return route.fulfill({ json: chatDecision });
      }
      return route.fulfill({ status: 404 });
    });

    await page.setViewportSize({ width: accept ? 1440 : 360, height: 850 });
    async function openChat() {
      await page.goto("/app");
      if (!accept) await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
      await page.getByRole("button", { name: "Greenie", exact: true }).click();
      await page.getByRole("button", { name: /Gợi ý một ngày/ }).click();
    }
    await openChat();
    const reply = page.getByRole("log").locator("article").filter({ hasText: "Gợi ý từ Greenie" });
    await expect(reply.getByText("Xem thực đơn đang lưu")).toBeVisible();
    const choose = reply.getByRole("button", { name: accept ? "Chấp nhận" : "Từ chối", exact: true });
    await choose.press("Enter");
    if (accept) {
      await expect(reply.getByRole("alert")).toContainText("Thực đơn đã thay đổi.");
      await choose.click();
    }
    const result = accept ? "Đã chấp nhận và lưu vào lịch thực đơn." : "Đã từ chối đề xuất.";
    await expect(reply.getByText(result, { exact: true })).toBeVisible();
    await openChat();
    await expect(reply.getByText(result, { exact: true })).toBeVisible();
    await expect(choose).toHaveCount(0);
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(accept ? 1440 : 360);
  });
}

test("confirms a meal overwrite in chat using the displayed review message", async ({ page }) => {
  const summary = { id: "meal-review", title: "Thực đơn hôm nay", createdAt: "2026-12-18T09:00:00Z" };
  const messages: Array<{ id: string; role: string; content: string; createdAt: string; sources: []; mealReviewDate?: string }> = [];
  let submitted = 0;
  await mockApi(page, "USER", async (route, path) => {
    if (path === "/conversations") return route.fulfill({ json: [summary] });
    if (path === "/conversations/meal-review") return route.fulfill({ json: { ...summary, messages } });
    if (path === "/conversations/meal-review/messages") {
      const input = route.request().postDataJSON();
      submitted += 1;
      const asksToReplace = submitted % 2 === 1;
      if (asksToReplace) {
        expect(input).toEqual({ content: "Ghi đè lên thực đơn hôm nay", requestId: expect.any(String) });
      } else {
        expect(input).toEqual({ content: submitted === 2 ? "Giữ thực đơn hiện tại" : "Xác nhận ghi đè",
          requestId: expect.any(String), mealReviewMessageId: `review-${submitted - 1}` });
      }
      messages.push({ id: `user-${submitted}`, role: "USER", content: input.content, createdAt: summary.createdAt, sources: [] });
      messages.push(asksToReplace
        ? { id: `review-${submitted}`, role: "ASSISTANT", content: "Ngày 18/12/2026 đã có thực đơn. Bạn có muốn thay không?",
            createdAt: summary.createdAt, sources: [], mealReviewDate: "2026-12-18" }
        : { id: `decision-${submitted}`, role: "ASSISTANT",
            content: submitted === 2 ? "Mình sẽ giữ thực đơn hiện tại." : "Đã ghi đè thực đơn ngày 18/12/2026.",
            createdAt: summary.createdAt, sources: [] });
      return route.fulfill({ json: { ...summary, messages } });
    }
    return route.fulfill({ status: 404 });
  });
  await page.goto("/app");
  await page.getByRole("button", { name: "Greenie", exact: true }).click();
  await page.getByRole("button", { name: /Thực đơn hôm nay/ }).click();
  const composer = page.getByRole("textbox", { name: "Câu hỏi", exact: true });
  await composer.fill("Ghi đè lên thực đơn hôm nay");
  await composer.press("Enter");
  const confirm = page.getByRole("button", { name: "Xác nhận ghi đè" });
  await expect(confirm).toBeVisible();
  expect(submitted).toBe(1);
  await page.getByRole("button", { name: "Giữ thực đơn hiện tại" }).click();
  await expect(page.getByText("Mình sẽ giữ thực đơn hiện tại.")).toBeVisible();
  await expect(confirm).toHaveCount(0);
  await composer.fill("Ghi đè lên thực đơn hôm nay");
  await composer.press("Enter");
  await confirm.click();
  await expect(page.getByText("Đã ghi đè thực đơn ngày 18/12/2026.")).toBeVisible();
  await expect(confirm).toHaveCount(0);
});

test("US05 TC-10 TC-15 uploads a PDF for review, activates it and revokes it", async ({ page }) => {
  const doc = {
    id: "pdf", title: "Bảng thành phần", publisher: "Viện Dinh dưỡng", publicationYear: 2007,
    sourceUrl: null, version: "2007", status: "QUEUED", chunkCount: 0, errorCode: null, checksum: "a".repeat(64),
  };
  const chunks = [{ pageStart: 14, pageEnd: 14, content: "Gạo nếp cái · 1001", extractionMethod: "VERIFIED_TRANSCRIPTION" }];
  let uploaded = false;
  let detailReads = 0;
  await mockApi(page, "ADMIN", async (route, path) => {
    if (path === "/admin/rag-documents" && route.request().method() === "POST") {
      expect(route.request().headers()["content-type"]).toMatch(/^multipart\/form-data; boundary=/);
      expect(route.request().postData()).toContain('name="pages"\r\n\r\n14');
      expect(route.request().postData()).toContain('name="transcriptions"\r\n\r\n{"14":"Gạo nếp cái"}');
      uploaded = true;
      return route.fulfill({ status: 202, json: doc });
    }
    if (path === "/admin/rag-documents") return route.fulfill({ json: uploaded ? [doc] : [] });
    if (path === "/admin/rag-documents/pdf") {
      if (++detailReads === 1) return route.fulfill({ json: { ...doc, status: "PROCESSING", chunks: [] } });
      doc.status = doc.status === "QUEUED" ? "READY" : doc.status;
      doc.chunkCount = 1;
      return route.fulfill({ json: { ...doc, chunks } });
    }
    if (path.endsWith("/activate")) doc.status = "ACTIVE";
    if (path.endsWith("/revoke")) doc.status = "REVOKED";
    return route.fulfill({ json: doc });
  });

  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto("/app");
  await page.getByRole("button", { name: "Điều hướng", exact: true }).click();
  await page.getByRole("button", { name: "Tài liệu RAG" }).click();
  await page.getByLabel("Tiêu đề").fill("Bảng thành phần");
  await page.getByLabel("Đơn vị phát hành").fill("Viện Dinh dưỡng");
  await page.getByLabel("Phiên bản").fill("2007");
  await page.getByLabel("Trang PDF").fill("14");
  await page.getByText("Bản chép đối chiếu (tùy chọn)", { exact: true }).click();
  await page.getByLabel("Bản chép theo trang").fill('{"14":"Gạo nếp cái"}');
  await page.getByLabel("Tệp PDF").setInputFiles({ name: "nutrition.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7") });
  await page.getByRole("button", { name: "Nạp PDF" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đang xử lý · 0 đoạn" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kích hoạt" })).toHaveCount(0);
  await expect(page.getByText("Gạo nếp cái · 1001")).toBeVisible();
  await expect(page.getByRole("link", { name: /Mở PDF.*14/ })).toHaveAttribute("href", "/api/v1/admin/rag-documents/pdf/file#page=14");
  await page.getByRole("button", { name: "Kích hoạt" }).click();
  await expect(page.getByRole("button", { name: "Thu hồi" })).toBeVisible();
  page.once("dialog", dialog => void dialog.accept());
  await page.getByRole("button", { name: "Thu hồi" }).click();
  await expect(page.getByRole("heading", { name: "Bảng thành phần" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Kích hoạt" })).toHaveCount(0);
  await expect(page.getByText("Đã thu hồi").first()).toBeVisible();
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.locator("body").evaluate(body => body.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
