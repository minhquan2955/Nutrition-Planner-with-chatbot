export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fieldErrors: Record<string, string> = {}, public traceId = "") { super(message); }
}
let sessionContext = "";
export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const multipart = body instanceof FormData;
  if (body !== undefined && !multipart) headers["Content-Type"] = "application/json";
  if (method !== "GET") {
    if (sessionContext) headers["X-Session-Context"] = sessionContext;
    const response = await fetch("/api/v1/auth/csrf", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("Không thể lấy mã bảo vệ. Vui lòng tải lại trang.");
    const csrf = await response.json();
    headers[csrf.headerName] = csrf.token;
  }
  const response = await fetch(`/api/v1${path}`, { method, headers, credentials: "same-origin", cache: "no-store", body: multipart ? body : JSON.stringify(body) });
  if (!response.ok) {
    const error = await response.json().catch(() => ({
      message: response.status === 413
        ? "Tệp tải lên vượt quá dung lượng cho phép."
        : "Không kết nối được máy chủ. Vui lòng thử lại.",
    }));
    if (error.code === "SESSION_CHANGED" || (response.status === 401 && path !== "/auth/login" && sessionContext)) {
      sessionContext = "";
      window.dispatchEvent(new Event("nutrition-session-changed"));
    }
    throw new ApiError(response.status, error.code, error.message, error.fieldErrors, error.traceId);
  }
  const result = response.status === 204 ? undefined : await response.json();
  if (path === "/auth/login" || (path === "/auth/me" && method === "GET")) sessionContext = result.sessionContext;
  if (["/auth/logout", "/auth/change-password", "/auth/login"].includes(path)) {
    if (path !== "/auth/login") sessionContext = "";
    // Notification only; credentials and personal data never enter browser storage.
    try { localStorage.setItem("nutrition-auth-change", crypto.randomUUID()); } catch { /* Server context guard still applies when storage is disabled. */ }
  }
  return result as T;
}
export type Account = { id: string; email: string; displayName: string; role: "USER" | "ADMIN"; birthDate?: string | null; avatarUrl?: string | null };
export type Profile = {
  expectedVersion: number; birthDate: string; sexForFormula: string; heightCm: number; weightKg: number;
  activityLevel: string; goal: string; targetWeightKg?: number | null;
};
export type Metrics = { bmi: number; estimatedBmr: number; tdee: number; targetKcal: number; proteinG: number; carbohydrateG: number; fatG: number; waterMl: number };
export type ProfileView = { id: string; version: number; profile: Profile; adult: boolean; metrics: Metrics | null; ruleVersion: string | null; formulaName: string | null; sourceReference: string | null; calculatedAt: string | null };
export type FoodLookupItem = {
  id: string; name: string; preparationState: string;
  kcalPer100g: number; proteinPer100g: number; fatPer100g: number; carbohydratePer100g: number;
  imageUrl?: string | null;
};
export type DiaryMealSlot = "BREAKFAST" | "LUNCH" | "DINNER" | "SNACK";
export type NutritionTotals = { kcal: number; proteinG: number; carbohydrateG: number; fatG: number };
export type DiaryEntry = {
  id: string; entryDate: string; mealSlot: DiaryMealSlot; sourceType: "FOOD_LOOKUP" | "MEAL_PLAN";
  foodLookupId: string | null; recipeId: string | null; itemName: string; imageUrl: string | null;
  unit: "GRAM" | "SERVING"; quantityValue: number;
  kcal: number; proteinG: number; carbohydrateG: number; fatG: number; note: string | null;
};
export type DayDiary = { date: string; entryCount: number; totals: NutritionTotals; entries: DiaryEntry[] };
export type DaySummary = { date: string; entryCount: number; totals: NutritionTotals };
export type DiarySummary = { startDate: string; endDate: string; days: number; series: DaySummary[] };
export type GroceryUsage = {
  date: string; mealSlot: string; recipeName: string; grams: number;
};
export type GroceryItem = {
  ingredientId: string; name: string; preparationState: string;
  totalGrams: number; recipeNames: string[]; usages?: GroceryUsage[];
};
export type GroceryList = {
  startDate: string; endDate: string; dayCount: number; daysCovered: number;
  totalItems: number; items: GroceryItem[];
};
export type ReportTarget = { kcal: number; proteinG: number; carbohydrateG: number; fatG: number; waterMl: number };
export type MacroShare = { proteinPct: number; carbohydratePct: number; fatPct: number };
export type ReportDayPoint = {
  date: string; entryCount: number; kcal: number; proteinG: number; carbohydrateG: number; fatG: number;
  status: "EMPTY" | "NO_TARGET" | "ON_TARGET" | "UNDER" | "OVER";
};
export type MetricPoint = { date: string; amount: number };
export type NutritionReport = {
  range: "day" | "week" | "month"; startDate: string; endDate: string; days: number; loggedDays: number;
  target: ReportTarget | null; totalKcal: number; avgKcal: number;
  avgProteinG: number; avgCarbG: number; avgFatG: number;
  macroShare: MacroShare;
  onTargetDays: number; underTargetDays: number; overTargetDays: number; complianceRatePct: number | null;
  series: ReportDayPoint[];
  weightTrend: MetricPoint[]; weightStart: number | null; weightEnd: number | null; weightDelta: number | null;
  waterLoggedDays: number; avgWaterMl: number;
};
export type PublicCalculatorResult = {
  adult: boolean; age: number; bmiCategory: string | null; metrics: Metrics | null;
  ruleVersion: string; formulaName: string; sourceReference: string;
};
export type AdminOverview = {
  totalUsers: number; activeUsers: number; lockedUsers: number; adminUsers: number;
  totalFoods: number; totalRagDocuments: number; activeRagDocuments: number;
  totalMealPlanJobs: number; succeededMealPlanJobs: number; failedMealPlanJobs: number;
  totalDiaryEntries: number;
};
export type AdminUser = {
  id: string; email: string; displayName: string; role: "USER" | "ADMIN";
  status: "ACTIVE" | "LOCKED"; createdAt: string;
};
export type AdminFood = {
  id: string; name: string; preparationState: string | null;
  kcalPer100g: number; proteinPer100g: number; fatPer100g: number; carbohydratePer100g: number;
  sourceTitle: string; sourceLocator: string; imageUrl: string | null;
};
