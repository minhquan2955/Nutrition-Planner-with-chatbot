package vn.nutrition.mealplan;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

/**
 * Bộ kiểm tra ràng buộc nghiệp vụ tại Backend (Spring Boot) cho thực đơn do AI
 * đề xuất
 * hoặc thực đơn do người dùng điều chỉnh / áp dụng lại từ lịch sử.
 *
 * <p>
 * Nguyên tắc cốt lõi theo báo cáo (Mục 2.2, 3.3.2–3.3.4, 4.2, 4.3.2, 4.3.5):
 * <ul>
 * <li>AI chỉ đóng vai trò đề xuất; Backend là nguồn quyết định duy nhất về dinh
 * dưỡng,
 * dị ứng, chế độ ăn và chi phí (không dùng số tổng do AI tự khai báo).</li>
 * <li>Thực đơn 1 hoặc 7 ngày chỉ được lưu khi toàn bộ các ngày đều đạt ràng
 * buộc bắt buộc.</li>
 * <li>Nếu chưa đạt, trả về danh sách lỗi cụ thể để Backend gửi lại AI sửa (tối
 * đa 3 lượt trong 180s).</li>
 * </ul>
 */
@Component
public class MealPlanValidator {
    // Giới hạn khẩu phần chuẩn mặc định khi công thức không quy định riêng: [0.5,
    // 3.0], bước nhảy 0.25
    public static final BigDecimal DEFAULT_MIN_SERVINGS = new BigDecimal("0.5");
    public static final BigDecimal DEFAULT_MAX_SERVINGS = new BigDecimal("3.0");
    public static final BigDecimal DEFAULT_SERVING_STEP = new BigDecimal("0.25");

    // Sai số cho phép giữa tổng kcal tính từ danh mục và kcal mục tiêu mỗi ngày:
    // ±5%
    public static final BigDecimal KCAL_TOLERANCE_RATIO = new BigDecimal("0.05");
    public static final int MAX_EXPLANATION_LENGTH = 280;
    public static final int MIN_MEALS_PER_DAY = 3;
    public static final int MAX_MEALS_PER_DAY = 5;

    // Giới hạn kích thước JSON đầu vào để tránh payload quá lớn cho cả thực đơn 7
    // ngày
    private static final int MAX_JSON_PAYLOAD_CHARS = 64_000;
    private static final BigDecimal ONE_HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal MIN_KCAL_FACTOR = BigDecimal.ONE.subtract(KCAL_TOLERANCE_RATIO); // 0.95
    private static final BigDecimal MAX_KCAL_FACTOR = BigDecimal.ONE.add(KCAL_TOLERANCE_RATIO); // 1.05

    /**
     * Bảng ánh xạ chế độ ăn của người dùng với các nhãn diet_tags hợp lệ của công
     * thức:
     * - VEGAN: chỉ chấp nhận món thuần chay.
     * - VEGETARIAN: chấp nhận món chay có trứng/sữa hoặc thuần chay.
     * - OMNIVORE: chấp nhận cả món thông thường, chay trứng/sữa và thuần chay.
     */
    private static final Map<DietType, Set<String>> COMPATIBLE_DIET_TAGS = Map.of(
            DietType.VEGAN, Set.of("VEGAN"),
            DietType.VEGETARIAN, Set.of("VEGETARIAN", "VEGAN"),
            DietType.OMNIVORE, Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"));

    /** Trạng thái hoạt động của nguyên liệu hoặc công thức trong danh mục. */
    public enum RecordStatus {
        ACTIVE, INACTIVE
    }

    /** Chế độ ăn người dùng khai báo trong bảng dietary_preferences. */
    public enum DietType {
        OMNIVORE, VEGETARIAN, VEGAN
    }

    /** Loại bữa ăn trong ngày (3 bữa chính + các bữa phụ). */
    public enum MealSlot {
        BREAKFAST,
        MORNING_SNACK,
        LUNCH,
        AFTERNOON_SNACK,
        DINNER,
        EVENING_SNACK,
        SNACK;

        /**
         * Chuẩn hóa tên bữa ăn từ JSON/chuỗi tiếng Anh hoặc tiếng Việt về enum
         * MealSlot.
         */
        public static MealSlot parse(String raw) {
            if (raw == null) {
                throw new IllegalArgumentException("Missing meal slot");
            }
            return switch (raw.strip().toUpperCase(Locale.ROOT)) {
                case "BREAKFAST", "SANG", "SÁNG", "BUA_SANG" -> BREAKFAST;
                case "LUNCH", "TRUA", "TRƯA", "BUA_TRUA" -> LUNCH;
                case "DINNER", "TOI", "TỐI", "BUA_TOI" -> DINNER;
                case "MORNING_SNACK", "SNACK_1", "PHU_SANG" -> MORNING_SNACK;
                case "AFTERNOON_SNACK", "SNACK_2", "PHU_CHIEU" -> AFTERNOON_SNACK;
                case "EVENING_SNACK", "SNACK_3", "PHU_TOI" -> EVENING_SNACK;
                case "SNACK", "PHU", "BỮA PHỤ", "BUA_PHU" -> SNACK;
                default -> throw new IllegalArgumentException("Unsupported meal slot: " + raw);
            };
        }
    }

    /**
     * Thành phần dinh dưỡng chuẩn hóa trên basisGrams (mặc định 100g ăn được) từ
     * bảng nutrient_values.
     */
    public record NutrientSpec(
            BigDecimal basisGrams,
            BigDecimal kcal,
            BigDecimal proteinG,
            BigDecimal carbohydrateG,
            BigDecimal fatG) {
    }

    /**
     * Thông tin nguyên liệu theo phiên bản từ bảng ingredients, dùng ingredientKey
     * để đối chiếu dị ứng xuyên phiên bản.
     */
    public record IngredientSpec(
            UUID id,
            UUID ingredientKey,
            String name,
            RecordStatus status,
            Set<String> allergenFlags,
            BigDecimal pricePer100g,
            NutrientSpec nutrients) {
    }

    /**
     * Một dòng nguyên liệu và khối lượng (gam) cho toàn bộ công thức từ bảng
     * recipe_ingredients.
     */
    public record RecipeIngredientSpec(IngredientSpec ingredient, BigDecimal quantityG) {
    }

    /**
     * Đặc tả công thức món ăn từ bảng recipes, kèm tùy chọn giới hạn khẩu phần
     * riêng của món.
     */
    public record RecipeSpec(
            UUID id,
            UUID recipeKey,
            int version,
            String name,
            RecordStatus status,
            Set<String> dietTags,
            BigDecimal standardServings,
            BigDecimal finishedWeightG,
            BigDecimal estimatedCost,
            BigDecimal minServings,
            BigDecimal maxServings,
            BigDecimal servingStep,
            List<RecipeIngredientSpec> ingredients) {
        /**
         * Constructor rút gọn dùng giới hạn khẩu phần mặc định của hệ thống ([0.5,
         * 3.0], bước 0.25).
         */
        public RecipeSpec(
                UUID id,
                UUID recipeKey,
                int version,
                String name,
                RecordStatus status,
                Set<String> dietTags,
                BigDecimal standardServings,
                BigDecimal finishedWeightG,
                BigDecimal estimatedCost,
                List<RecipeIngredientSpec> ingredients) {
            this(id, recipeKey, version, name, status, dietTags, standardServings, finishedWeightG,
                    estimatedCost, null, null, null, ingredients);
        }
    }

    /**
     * Ngữ cảnh hồ sơ, mục tiêu dinh dưỡng và các loại trừ của người dùng tại thời
     * điểm kiểm tra
     * (tổng hợp từ nutrition_profiles, dietary_preferences, allergies,
     * profile_disliked_foods, calculation_snapshots).
     */
    public record ValidationContext(
            boolean adult,
            boolean selfDeclaredHealthy,
            boolean pregnant,
            boolean breastfeeding,
            boolean requiresTherapeuticDiet,
            String unresolvedAllergies,
            LocalDate startDate,
            int durationDays,
            DietType dietType,
            int mealsPerDay,
            BigDecimal dailyBudget,
            BigDecimal targetKcal,
            BigDecimal targetProteinG,
            BigDecimal targetCarbohydrateG,
            BigDecimal targetFatG,
            Set<UUID> allergyIngredientKeys,
            Set<UUID> dislikedIngredientKeys,
            Set<String> excludedAllergenFlags) {
    }

    /** Món ăn và số khẩu phần do AI đề xuất hoặc người dùng chỉnh sửa. */
    public record ProposedItem(UUID recipeId, BigDecimal servingMultiplier) {
    }

    /** Một bữa ăn trong ngày đề xuất. */
    public record ProposedMeal(MealSlot slot, Integer sequenceNumber, List<ProposedItem> items) {
    }

    /** Một ngày trong thực đơn đề xuất. */
    public record ProposedDay(LocalDate date, List<ProposedMeal> meals) {
    }

    /** Toàn bộ thực đơn đề xuất (1 hoặc 7 ngày) kèm giải thích ngắn. */
    public record ProposedPlan(String explanation, List<ProposedDay> days) {
    }

    /** Chi tiết một vi phạm ràng buộc để hiển thị hoặc phản hồi cho AI sửa lại. */
    public record Violation(
            String code,
            Integer dayIndex,
            LocalDate date,
            MealSlot mealSlot,
            UUID recipeId,
            String message) {
    }

    /**
     * Món ăn đã được Backend tính lại dinh dưỡng và chi phí theo khẩu phần, sẵn
     * sàng lưu meal_plan_items.
     */
    public record ValidatedItem(
            UUID recipeId,
            UUID recipeKey,
            int recipeVersion,
            String recipeName,
            BigDecimal servingMultiplier,
            BigDecimal kcal,
            BigDecimal proteinG,
            BigDecimal carbohydrateG,
            BigDecimal fatG,
            BigDecimal estimatedCost) {
    }

    /** Bữa ăn đã kiểm tra hợp lệ kèm tổng dinh dưỡng và chi phí. */
    public record ValidatedMeal(
            MealSlot slot,
            int sequenceNumber,
            List<ValidatedItem> items,
            BigDecimal totalKcal,
            BigDecimal totalProteinG,
            BigDecimal totalCarbohydrateG,
            BigDecimal totalFatG,
            BigDecimal totalCost) {
    }

    /**
     * Ngày thực đơn hợp lệ kèm tổng hợp dinh dưỡng, chi phí và % sai lệch kcal so
     * với mục tiêu.
     */
    public record ValidatedDay(
            LocalDate date,
            BigDecimal targetKcal,
            BigDecimal dailyBudget,
            List<ValidatedMeal> meals,
            BigDecimal totalKcal,
            BigDecimal totalProteinG,
            BigDecimal totalCarbohydrateG,
            BigDecimal totalFatG,
            BigDecimal totalCost,
            BigDecimal kcalDeviationPercent) {
    }

    /**
     * Chỉ số ưu tiên mềm (mức bám macro và độ đa dạng món).
     * Chỉ dùng để tham khảo/xếp hạng, không bao giờ dùng để từ chối thực đơn đã đạt
     * ràng buộc bắt buộc.
     */
    public record SoftMetrics(
            BigDecimal avgKcalDeviationPercent,
            BigDecimal avgMacroDeviationPercent,
            BigDecimal recipeDiversityRatio) {
    }

    /** Thực đơn hoàn chỉnh đã vượt qua toàn bộ kiểm tra ràng buộc. */
    public record ValidatedPlan(
            String explanation,
            List<ValidatedDay> days,
            BigDecimal totalKcal,
            BigDecimal totalCost,
            SoftMetrics softMetrics) {
    }

    /** Kết quả kiểm tra trả về cho tầng điều phối (Worker / Service). */
    public record ValidationResult(boolean valid, ValidatedPlan plan, List<Violation> violations) {
        /**
         * Định dạng danh sách vi phạm thành thông báo tiếng Việt ngắn gọn
         * để đính kèm vào prompt gửi lại AI trong lượt sửa tiếp theo.
         */
        public String formatFeedbackForAi() {
            if (valid || violations.isEmpty()) {
                return "";
            }
            var lines = new ArrayList<String>(violations.size());
            for (var v : violations) {
                var prefix = new StringBuilder("[").append(v.code()).append("]");
                if (v.date() != null) {
                    prefix.append(" Ngày ").append(v.date());
                } else if (v.dayIndex() != null) {
                    prefix.append(" Ngày #").append(v.dayIndex() + 1);
                }
                if (v.mealSlot() != null) {
                    prefix.append(" · ").append(v.mealSlot());
                }
                lines.add(prefix + ": " + v.message());
            }
            return String.join("\n", lines);
        }
    }

    /** Record nội bộ gom tổng dinh dưỡng và chi phí sau khi tính lại cho 1 món. */
    private record NutrientTotals(
            BigDecimal kcal,
            BigDecimal proteinG,
            BigDecimal carbohydrateG,
            BigDecimal fatG,
            BigDecimal cost) {
    }

    private final ObjectReader jsonReader;

    public MealPlanValidator(ObjectMapper json) {
        Objects.requireNonNull(json, "ObjectMapper must not be null");
        // Bật chế độ đọc JSON nghiêm ngặt: chặn token thừa, khóa trùng lặp và giữ chính
        // xác số thực bằng BigDecimal
        this.jsonReader = json.reader()
                .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
                .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
                .with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    }

    /**
     * Phân tích JSON đầu ra từ AI (đã qua Structured Outputs / Guardrails) và kiểm
     * tra toàn bộ ràng buộc nghiệp vụ.
     */
    public ValidationResult validateJson(
            String aiJsonOutput,
            ValidationContext context,
            Map<UUID, RecipeSpec> catalog) {
        Objects.requireNonNull(context, "ValidationContext must not be null");
        Objects.requireNonNull(catalog, "Recipe catalog must not be null");
        if (aiJsonOutput == null || aiJsonOutput.isBlank() || aiJsonOutput.length() > MAX_JSON_PAYLOAD_CHARS) {
            return invalidResult(List.of(violation("MALFORMED_AI_OUTPUT", null, null, null, null,
                    "Phản hồi AI rỗng hoặc vượt quá độ dài cho phép.")));
        }
        ProposedPlan parsed;
        try {
            parsed = parseProposedPlan(aiJsonOutput);
        } catch (IllegalArgumentException | JsonProcessingException e) {
            return invalidResult(List.of(violation("MALFORMED_AI_OUTPUT", null, null, null, null,
                    "Đầu ra JSON của AI không đúng cấu trúc yêu cầu: " + e.getMessage())));
        }
        return validate(parsed, context, catalog);
    }

    /**
     * Kiểm tra thực đơn đầy đủ 1 hoặc 7 ngày theo điều kiện hồ sơ và các ràng buộc
     * bắt buộc trên từng ngày.
     */
    public ValidationResult validate(
            ProposedPlan plan,
            ValidationContext context,
            Map<UUID, RecipeSpec> catalog) {
        Objects.requireNonNull(context, "ValidationContext must not be null");
        Objects.requireNonNull(catalog, "Recipe catalog must not be null");

        var violations = new ArrayList<Violation>();
        validateBaseContext(context, violations);
        if (context.durationDays() != 1 && context.durationDays() != 7) {
            violations.add(violation("INVALID_DURATION", null, null, null, null,
                    "Thời lượng thực đơn chỉ hợp lệ với 1 hoặc 7 ngày."));
        }
        if (plan == null) {
            violations.add(violation("MISSING_PLAN", null, null, null, null,
                    "Không có dữ liệu thực đơn để kiểm tra."));
            return invalidResult(violations);
        }

        String explanation = plan.explanation() == null ? "" : plan.explanation().strip();
        if (explanation.isEmpty() || explanation.length() > MAX_EXPLANATION_LENGTH) {
            violations.add(violation("INVALID_EXPLANATION", null, null, null, null,
                    "Giải thích thực đơn phải từ 1 đến " + MAX_EXPLANATION_LENGTH + " ký tự."));
        }

        List<ProposedDay> days = plan.days();
        if (days == null || days.isEmpty()) {
            violations.add(violation("MISSING_DAYS", null, null, null, null,
                    "Thực đơn phải có danh sách ngày."));
            return invalidResult(violations);
        }
        if ((context.durationDays() == 1 || context.durationDays() == 7) && days.size() != context.durationDays()) {
            violations.add(violation("DAY_COUNT_MISMATCH", null, null, null, null,
                    "Số ngày thực đơn không khớp yêu cầu (" + days.size() + "/" + context.durationDays() + ")."));
        }

        // Dừng sớm nếu cấu trúc kế hoạch hoặc hồ sơ không hợp lệ trước khi đi vào từng
        // ngày
        if (!violations.isEmpty()) {
            return invalidResult(violations);
        }

        var seenDates = new HashSet<LocalDate>();
        var validatedDays = new ArrayList<ValidatedDay>(days.size());
        for (int i = 0; i < days.size(); i++) {
            ProposedDay day = days.get(i);
            LocalDate expectedDate = context.startDate() == null ? null : context.startDate().plusDays(i);
            ValidatedDay validatedDay = validateSingleDay(i, expectedDate, day, seenDates, context, catalog,
                    violations);
            if (validatedDay != null) {
                validatedDays.add(validatedDay);
            }
        }

        // Chỉ chấp nhận khi toàn bộ các ngày đều đạt; không lưu kết quả dở dang cho
        // thực đơn tuần
        if (!violations.isEmpty()) {
            return invalidResult(violations);
        }
        return buildSuccessResult(explanation, validatedDays, context);
    }

    /**
     * Kiểm tra lại một ngày thực đơn đơn lẻ theo hồ sơ hiện tại.
     * Dùng cho FR-07 (đổi món/khẩu phần) và FR-08 (áp dụng lại thực đơn cũ từ lịch
     * sử).
     */
    public ValidationResult validateDay(
            ProposedDay day,
            ValidationContext context,
            Map<UUID, RecipeSpec> catalog) {
        Objects.requireNonNull(context, "ValidationContext must not be null");
        Objects.requireNonNull(catalog, "Recipe catalog must not be null");

        var violations = new ArrayList<Violation>();
        validateBaseContext(context, violations);
        if (day == null) {
            violations.add(violation("MISSING_DAY", 0, null, null, null,
                    "Không có dữ liệu ngày thực đơn để kiểm tra."));
            return invalidResult(violations);
        }
        if (!violations.isEmpty()) {
            return invalidResult(violations);
        }

        var seenDates = new HashSet<LocalDate>();
        ValidatedDay validatedDay = validateSingleDay(0, day.date(), day, seenDates, context, catalog, violations);
        if (!violations.isEmpty() || validatedDay == null) {
            return invalidResult(violations);
        }
        return buildSuccessResult("Kiểm tra ngày thực đơn hợp lệ.", List.of(validatedDay), context);
    }

    /**
     * Kiểm tra điều kiện cá nhân hóa (người trưởng thành khỏe mạnh), dị ứng chưa
     * ánh xạ và tham số mục tiêu.
     */
    private void validateBaseContext(ValidationContext context, List<Violation> violations) {
        if (!context.adult()
                || !context.selfDeclaredHealthy()
                || context.pregnant()
                || context.breastfeeding()
                || context.requiresTherapeuticDiet()) {
            violations.add(violation("INELIGIBLE_PROFILE", null, null, null, null,
                    "Hồ sơ không thuộc phạm vi cá nhân hóa (người từ 18 tuổi tự khai báo khỏe mạnh, không mang thai/cho con bú, không cần chế độ ăn điều trị)."));
        }
        if (context.unresolvedAllergies() != null && !context.unresolvedAllergies().isBlank()) {
            violations.add(violation("UNRESOLVED_ALLERGIES", null, null, null, null,
                    "Còn dị ứng chưa ánh xạ tới nguyên liệu chuẩn hóa; cần làm rõ trước khi tạo hoặc áp dụng thực đơn."));
        }
        if (context.dietType() == null) {
            violations.add(violation("MISSING_DIET_TYPE", null, null, null, null,
                    "Thiếu thông tin chế độ ăn của hồ sơ."));
        }
        if (context.mealsPerDay() < MIN_MEALS_PER_DAY || context.mealsPerDay() > MAX_MEALS_PER_DAY) {
            violations.add(violation("INVALID_MEALS_PER_DAY", null, null, null, null,
                    "Số bữa mỗi ngày phải nằm trong khoảng từ 3 đến 5."));
        }
        if (context.dailyBudget() == null || context.dailyBudget().signum() < 0) {
            violations.add(violation("INVALID_BUDGET", null, null, null, null,
                    "Ngân sách ngày phải lớn hơn hoặc bằng 0 VND."));
        }
        if (context.targetKcal() == null || context.targetKcal().signum() <= 0) {
            violations.add(violation("INVALID_TARGET_KCAL", null, null, null, null,
                    "Kcal mục tiêu ngày phải lớn hơn 0."));
        }
    }

    /**
     * Kiểm tra ngày thực hiện, số bữa ăn, từng món trong bữa, ngân sách ngày và
     * ngưỡng sai số ±5% kcal.
     */
    private ValidatedDay validateSingleDay(
            int dayIndex,
            LocalDate expectedDate,
            ProposedDay day,
            Set<LocalDate> seenDates,
            ValidationContext context,
            Map<UUID, RecipeSpec> catalog,
            List<Violation> violations) {
        if (day == null) {
            violations.add(violation("MISSING_DAY", dayIndex, expectedDate, null, null,
                    "Dữ liệu ngày thứ " + (dayIndex + 1) + " bị trống."));
            return null;
        }
        LocalDate date = day.date();
        if (date == null) {
            violations.add(violation("MISSING_DATE", dayIndex, expectedDate, null, null,
                    "Thiếu ngày thực hiện cho ngày thứ " + (dayIndex + 1) + "."));
        } else {
            if (!seenDates.add(date)) {
                violations.add(violation("DUPLICATE_DATE", dayIndex, date, null, null,
                        "Ngày " + date + " bị lặp lại trong thực đơn."));
            }
            if (expectedDate != null && !date.equals(expectedDate)) {
                violations.add(violation("DATE_MISMATCH", dayIndex, date, null, null,
                        "Ngày thực đơn phải là " + expectedDate + " thay vì " + date + "."));
            }
        }

        List<ProposedMeal> meals = day.meals();
        if (meals == null || meals.size() != context.mealsPerDay()) {
            int actualCount = meals == null ? 0 : meals.size();
            violations.add(violation("MEAL_COUNT_MISMATCH", dayIndex, date, null, null,
                    "Số bữa trong ngày phải là " + context.mealsPerDay() + " (hiện có " + actualCount + ")."));
            return null;
        }

        var seenSlots = new HashSet<MealSlot>();
        var seenSequences = new HashSet<Integer>();
        var validatedMeals = new ArrayList<ValidatedMeal>(meals.size());
        BigDecimal dayKcal = BigDecimal.ZERO;
        BigDecimal dayProtein = BigDecimal.ZERO;
        BigDecimal dayCarb = BigDecimal.ZERO;
        BigDecimal dayFat = BigDecimal.ZERO;
        BigDecimal dayCost = BigDecimal.ZERO;

        // Đánh dấu mốc lỗi trước khi duyệt các bữa của ngày này để tránh so sánh
        // kcal/chi phí trên tổng bị thiếu món
        int mealViolationsStart = violations.size();

        for (int m = 0; m < meals.size(); m++) {
            ProposedMeal meal = meals.get(m);
            if (meal == null || meal.slot() == null) {
                violations.add(violation("MISSING_MEAL_SLOT", dayIndex, date, null, null,
                        "Thiếu loại bữa ăn ở vị trí #" + (m + 1) + "."));
                continue;
            }
            MealSlot slot = meal.slot();
            if (!seenSlots.add(slot)) {
                violations.add(violation("DUPLICATE_MEAL_SLOT", dayIndex, date, slot, null,
                        "Loại bữa " + slot + " bị lặp lại trong cùng ngày."));
            }
            int seq = meal.sequenceNumber() != null ? meal.sequenceNumber() : m + 1;
            if (seq < 1 || seq > context.mealsPerDay() || !seenSequences.add(seq)) {
                violations.add(violation("INVALID_MEAL_SEQUENCE", dayIndex, date, slot, null,
                        "Thứ tự bữa " + seq + " không hợp lệ hoặc bị trùng."));
            }

            List<ProposedItem> items = meal.items();
            if (items == null || items.isEmpty()) {
                violations.add(violation("EMPTY_MEAL", dayIndex, date, slot, null,
                        "Mỗi bữa ăn phải có ít nhất một món."));
                continue;
            }

            ValidatedMeal validatedMeal = validateMeal(dayIndex, date, slot, seq, items, context, catalog, violations);
            if (validatedMeal != null) {
                validatedMeals.add(validatedMeal);
                dayKcal = dayKcal.add(validatedMeal.totalKcal());
                dayProtein = dayProtein.add(validatedMeal.totalProteinG());
                dayCarb = dayCarb.add(validatedMeal.totalCarbohydrateG());
                dayFat = dayFat.add(validatedMeal.totalFatG());
                dayCost = dayCost.add(validatedMeal.totalCost());
            }
        }

        // Mọi ngày hợp lệ đều phải có đủ 3 bữa chính (sáng, trưa, tối)
        if (!seenSlots.contains(MealSlot.BREAKFAST) || !seenSlots.contains(MealSlot.LUNCH)
                || !seenSlots.contains(MealSlot.DINNER)) {
            violations.add(violation("MISSING_MAIN_MEAL", dayIndex, date, null, null,
                    "Thực đơn mỗi ngày phải có đủ ba bữa chính: BREAKFAST, LUNCH, DINNER."));
        }

        // Nếu trong ngày đã có món/bữa lỗi thì không đối chiếu ngân sách/kcal nữa để
        // tránh báo lỗi sai lệch giả
        if (violations.size() > mealViolationsStart) {
            return null;
        }

        if (dayCost.compareTo(context.dailyBudget()) > 0) {
            violations.add(violation("BUDGET_EXCEEDED", dayIndex, date, null, null,
                    "Chi phí tính toán trong ngày (" + formatDecimal(dayCost) + " VND) vượt ngân sách tối đa ("
                            + formatDecimal(context.dailyBudget()) + " VND)."));
        }

        BigDecimal minKcal = context.targetKcal().multiply(MIN_KCAL_FACTOR);
        BigDecimal maxKcal = context.targetKcal().multiply(MAX_KCAL_FACTOR);
        if (dayKcal.compareTo(minKcal) < 0 || dayKcal.compareTo(maxKcal) > 0) {
            violations.add(violation("CALORIE_OUT_OF_RANGE", dayIndex, date, null, null,
                    "Tổng kcal ngày (" + formatDecimal(dayKcal) + ") nằm ngoài ngưỡng ±5% của mục tiêu "
                            + formatDecimal(context.targetKcal()) + " kcal ["
                            + formatDecimal(round3(minKcal)) + " – " + formatDecimal(round3(maxKcal)) + "]."));
        }

        BigDecimal deviationPercent = dayKcal.subtract(context.targetKcal())
                .divide(context.targetKcal(), 6, RoundingMode.HALF_UP)
                .multiply(ONE_HUNDRED)
                .setScale(2, RoundingMode.HALF_UP);

        return new ValidatedDay(
                date,
                context.targetKcal(),
                context.dailyBudget(),
                List.copyOf(validatedMeals),
                dayKcal,
                dayProtein,
                dayCarb,
                dayFat,
                dayCost,
                deviationPercent);
    }

    /**
     * Kiểm tra từng món trong một bữa ăn: tồn tại, trạng thái ACTIVE, chế độ ăn,
     * khẩu phần và tính lại dinh dưỡng.
     */
    private ValidatedMeal validateMeal(
            int dayIndex,
            LocalDate date,
            MealSlot slot,
            int sequenceNumber,
            List<ProposedItem> items,
            ValidationContext context,
            Map<UUID, RecipeSpec> catalog,
            List<Violation> violations) {
        var usedRecipes = new HashSet<UUID>();
        var validatedItems = new ArrayList<ValidatedItem>(items.size());
        BigDecimal mealKcal = BigDecimal.ZERO;
        BigDecimal mealProtein = BigDecimal.ZERO;
        BigDecimal mealCarb = BigDecimal.ZERO;
        BigDecimal mealFat = BigDecimal.ZERO;
        BigDecimal mealCost = BigDecimal.ZERO;

        for (ProposedItem item : items) {
            if (item == null || item.recipeId() == null) {
                violations.add(violation("MISSING_RECIPE_ID", dayIndex, date, slot, null,
                        "Thiếu mã món ăn trong bữa " + slot + "."));
                continue;
            }
            UUID recipeId = item.recipeId();
            // Khóa chính bảng meal_plan_items là (meal_id, recipe_id) nên không cho trùng
            // món trong cùng bữa
            if (!usedRecipes.add(recipeId)) {
                violations.add(violation("DUPLICATE_RECIPE_IN_MEAL", dayIndex, date, slot, recipeId,
                        "Món ăn bị lặp lại trong cùng một bữa (" + slot + ")."));
                continue;
            }
            RecipeSpec recipe = catalog.get(recipeId);
            if (recipe == null || recipe.status() != RecordStatus.ACTIVE) {
                violations.add(violation("RECIPE_UNAVAILABLE", dayIndex, date, slot, recipeId,
                        "Món ăn không tồn tại hoặc đã ngừng sử dụng."));
                continue;
            }
            if (recipe.standardServings() == null || recipe.standardServings().signum() <= 0
                    || recipe.ingredients() == null || recipe.ingredients().isEmpty()) {
                violations.add(violation("INVALID_RECIPE_CATALOG_DATA", dayIndex, date, slot, recipeId,
                        "Dữ liệu công thức hoặc nguyên liệu của món '" + recipe.name() + "' không hợp lệ."));
                continue;
            }

            if (!isDietCompatible(recipe.dietTags(), context.dietType())) {
                violations.add(violation("DIET_INCOMPATIBLE", dayIndex, date, slot, recipeId,
                        "Món '" + recipe.name() + "' không phù hợp chế độ ăn " + context.dietType() + "."));
            }

            if (!isValidServing(item.servingMultiplier(), recipe)) {
                BigDecimal min = effectiveMinServing(recipe);
                BigDecimal max = effectiveMaxServing(recipe);
                BigDecimal step = effectiveServingStep(recipe);
                violations.add(violation("INVALID_SERVINGS", dayIndex, date, slot, recipeId,
                        "Khẩu phần của món '" + recipe.name() + "' phải nằm trong ["
                                + formatDecimal(min) + ", " + formatDecimal(max) + "] theo bước " + formatDecimal(step)
                                + "."));
                continue;
            }

            NutrientTotals totals = computeAndValidateIngredients(
                    dayIndex, date, slot, recipe, item.servingMultiplier(), context, violations);
            if (totals == null) {
                continue;
            }

            ValidatedItem validatedItem = new ValidatedItem(
                    recipe.id(),
                    recipe.recipeKey(),
                    recipe.version(),
                    recipe.name(),
                    item.servingMultiplier().stripTrailingZeros(),
                    totals.kcal(),
                    totals.proteinG(),
                    totals.carbohydrateG(),
                    totals.fatG(),
                    totals.cost());
            validatedItems.add(validatedItem);
            mealKcal = mealKcal.add(totals.kcal());
            mealProtein = mealProtein.add(totals.proteinG());
            mealCarb = mealCarb.add(totals.carbohydrateG());
            mealFat = mealFat.add(totals.fatG());
            mealCost = mealCost.add(totals.cost());
        }

        return new ValidatedMeal(
                slot,
                sequenceNumber,
                List.copyOf(validatedItems),
                mealKcal,
                mealProtein,
                mealCarb,
                mealFat,
                mealCost);
    }

    /**
     * Kiểm tra toàn bộ nguyên liệu cấu thành món ăn và tính lại kcal, P/C/F, chi
     * phí.
     *
     * <p>
     * Công thức quy đổi:
     * <ul>
     * <li>{@code factor = servings / standardServings}</li>
     * <li>{@code gramsUsed = quantityG * factor}</li>
     * <li>{@code nutrient = nutrientPerBasis * (gramsUsed / basisGrams)}</li>
     * </ul>
     */
    private NutrientTotals computeAndValidateIngredients(
            int dayIndex,
            LocalDate date,
            MealSlot slot,
            RecipeSpec recipe,
            BigDecimal servings,
            ValidationContext context,
            List<Violation> violations) {
        Set<UUID> allergies = context.allergyIngredientKeys() == null ? Set.of() : context.allergyIngredientKeys();
        Set<UUID> disliked = context.dislikedIngredientKeys() == null ? Set.of() : context.dislikedIngredientKeys();
        Set<String> excludedFlags = normalizeSet(context.excludedAllergenFlags());

        BigDecimal factor = servings.divide(recipe.standardServings(), 12, RoundingMode.HALF_UP);
        BigDecimal kcal = BigDecimal.ZERO;
        BigDecimal protein = BigDecimal.ZERO;
        BigDecimal carb = BigDecimal.ZERO;
        BigDecimal fat = BigDecimal.ZERO;
        BigDecimal ingredientCost = BigDecimal.ZERO;
        boolean allIngredientsHavePrice = true;
        boolean calculationValid = true;

        for (RecipeIngredientSpec line : recipe.ingredients()) {
            if (line == null || line.ingredient() == null || line.quantityG() == null
                    || line.quantityG().signum() <= 0) {
                violations.add(violation("INVALID_INGREDIENT_DATA", dayIndex, date, slot, recipe.id(),
                        "Thiếu thông tin định lượng nguyên liệu của món '" + recipe.name() + "'."));
                calculationValid = false;
                continue;
            }

            IngredientSpec ingredient = line.ingredient();
            if (ingredient.status() != RecordStatus.ACTIVE) {
                violations.add(violation("INGREDIENT_INACTIVE", dayIndex, date, slot, recipe.id(),
                        "Nguyên liệu '" + ingredient.name() + "' trong món '" + recipe.name() + "' đã ngừng sử dụng."));
                calculationValid = false;
            }

            // Đối chiếu theo ingredient_key để đảm bảo nhận diện đúng nguyên liệu dù công
            // thức dùng phiên bản khác
            UUID ingredientKey = ingredient.ingredientKey() != null ? ingredient.ingredientKey() : ingredient.id();
            if (allergies.contains(ingredientKey)) {
                violations.add(violation("ALLERGEN_VIOLATION", dayIndex, date, slot, recipe.id(),
                        "Món '" + recipe.name() + "' chứa nguyên liệu gây dị ứng: " + ingredient.name() + "."));
                calculationValid = false;
            }
            if (disliked.contains(ingredientKey)) {
                violations.add(violation("DISLIKED_FOOD_VIOLATION", dayIndex, date, slot, recipe.id(),
                        "Món '" + recipe.name() + "' chứa thực phẩm người dùng loại trừ: " + ingredient.name() + "."));
                calculationValid = false;
            }

            // Kiểm tra thêm theo cờ nhóm dị nguyên (VD: EGG, SOY, SHELLFISH)
            Set<String> flags = normalizeSet(ingredient.allergenFlags());
            for (String flag : flags) {
                if (excludedFlags.contains(flag)) {
                    violations.add(violation("ALLERGEN_FLAG_VIOLATION", dayIndex, date, slot, recipe.id(),
                            "Món '" + recipe.name() + "' chứa nhóm dị nguyên " + flag + " (" + ingredient.name()
                                    + ")."));
                    calculationValid = false;
                }
            }

            NutrientSpec nutrient = ingredient.nutrients();
            if (!isValidNutrient(nutrient)) {
                violations.add(violation("MISSING_NUTRIENT_DATA", dayIndex, date, slot, recipe.id(),
                        "Thiếu số liệu dinh dưỡng hợp lệ cho nguyên liệu '" + ingredient.name() + "'."));
                calculationValid = false;
                continue;
            }

            BigDecimal gramsUsed = line.quantityG().multiply(factor);
            BigDecimal ratio = gramsUsed.divide(nutrient.basisGrams(), 12, RoundingMode.HALF_UP);
            kcal = kcal.add(nutrient.kcal().multiply(ratio));
            protein = protein.add(nutrient.proteinG().multiply(ratio));
            carb = carb.add(nutrient.carbohydrateG().multiply(ratio));
            fat = fat.add(nutrient.fatG().multiply(ratio));

            if (ingredient.pricePer100g() != null) {
                if (ingredient.pricePer100g().signum() < 0) {
                    violations.add(violation("INVALID_PRICE_DATA", dayIndex, date, slot, recipe.id(),
                            "Giá nguyên liệu '" + ingredient.name() + "' không hợp lệ."));
                    calculationValid = false;
                } else {
                    ingredientCost = ingredientCost.add(
                            ingredient.pricePer100g().multiply(gramsUsed).divide(ONE_HUNDRED, 12,
                                    RoundingMode.HALF_UP));
                }
            } else {
                allIngredientsHavePrice = false;
            }
        }

        // Ưu tiên tính chi phí cộng dồn từ từng nguyên liệu; chỉ dùng estimatedCost của
        // công thức khi thiếu giá nguyên liệu lẻ
        BigDecimal resolvedCost;
        if (allIngredientsHavePrice) {
            resolvedCost = ingredientCost;
        } else if (recipe.estimatedCost() != null && recipe.estimatedCost().signum() >= 0) {
            resolvedCost = recipe.estimatedCost().multiply(factor);
        } else {
            violations.add(violation("MISSING_PRICE_DATA", dayIndex, date, slot, recipe.id(),
                    "Thiếu dữ liệu chi phí của món '" + recipe.name() + "' để đối chiếu ngân sách."));
            return null;
        }

        if (!calculationValid) {
            return null;
        }
        return new NutrientTotals(
                round3(kcal),
                round3(protein),
                round3(carb),
                round3(fat),
                round3(resolvedCost));
    }

    private boolean isValidNutrient(NutrientSpec n) {
        return n != null
                && n.basisGrams() != null && n.basisGrams().signum() > 0
                && n.kcal() != null && n.kcal().signum() >= 0
                && n.proteinG() != null && n.proteinG().signum() >= 0
                && n.carbohydrateG() != null && n.carbohydrateG().signum() >= 0
                && n.fatG() != null && n.fatG().signum() >= 0;
    }

    private boolean isDietCompatible(Set<String> recipeTags, DietType userDiet) {
        if (recipeTags == null || recipeTags.isEmpty() || userDiet == null) {
            return false;
        }
        Set<String> allowed = COMPATIBLE_DIET_TAGS.get(userDiet);
        for (String tag : recipeTags) {
            if (tag != null && allowed.contains(tag.strip().toUpperCase(Locale.ROOT))) {
                return true;
            }
        }
        return false;
    }

    /**
     * Kiểm tra khẩu phần nằm trong [min, max] và chia hết cho bước nhảy (mặc định
     * 0.25) tính từ min.
     */
    private boolean isValidServing(BigDecimal servings, RecipeSpec recipe) {
        if (servings == null || servings.signum() <= 0 || servings.stripTrailingZeros().scale() > 3) {
            return false;
        }
        BigDecimal min = effectiveMinServing(recipe);
        BigDecimal max = effectiveMaxServing(recipe);
        BigDecimal step = effectiveServingStep(recipe);
        if (min.signum() <= 0 || step.signum() <= 0 || max.compareTo(min) < 0) {
            return false;
        }
        if (servings.compareTo(min) < 0 || servings.compareTo(max) > 0) {
            return false;
        }
        return servings.subtract(min).remainder(step).compareTo(BigDecimal.ZERO) == 0;
    }

    private BigDecimal effectiveMinServing(RecipeSpec recipe) {
        return recipe.minServings() != null ? recipe.minServings() : DEFAULT_MIN_SERVINGS;
    }

    private BigDecimal effectiveMaxServing(RecipeSpec recipe) {
        return recipe.maxServings() != null ? recipe.maxServings() : DEFAULT_MAX_SERVINGS;
    }

    private BigDecimal effectiveServingStep(RecipeSpec recipe) {
        return recipe.servingStep() != null ? recipe.servingStep() : DEFAULT_SERVING_STEP;
    }

    /**
     * Tổng hợp kết quả hợp lệ và tính các chỉ số ưu tiên mềm (lệch kcal, lệch
     * macro, độ đa dạng món).
     */
    private ValidationResult buildSuccessResult(String explanation, List<ValidatedDay> days,
            ValidationContext context) {
        BigDecimal planKcal = BigDecimal.ZERO;
        BigDecimal planCost = BigDecimal.ZERO;
        BigDecimal sumAbsKcalDeviation = BigDecimal.ZERO;
        BigDecimal sumMacroDeviation = BigDecimal.ZERO;
        int totalItems = 0;
        var uniqueRecipes = new HashSet<UUID>();

        boolean hasMacroTargets = isPositive(context.targetProteinG())
                && isPositive(context.targetCarbohydrateG())
                && isPositive(context.targetFatG());

        for (ValidatedDay day : days) {
            planKcal = planKcal.add(day.totalKcal());
            planCost = planCost.add(day.totalCost());
            sumAbsKcalDeviation = sumAbsKcalDeviation.add(day.kcalDeviationPercent().abs());
            if (hasMacroTargets) {
                BigDecimal pErr = relativePercentDiff(day.totalProteinG(), context.targetProteinG());
                BigDecimal cErr = relativePercentDiff(day.totalCarbohydrateG(), context.targetCarbohydrateG());
                BigDecimal fErr = relativePercentDiff(day.totalFatG(), context.targetFatG());
                sumMacroDeviation = sumMacroDeviation.add(
                        pErr.add(cErr).add(fErr).divide(BigDecimal.valueOf(3), 6, RoundingMode.HALF_UP));
            }
            for (ValidatedMeal meal : day.meals()) {
                for (ValidatedItem item : meal.items()) {
                    totalItems++;
                    uniqueRecipes.add(item.recipeKey() != null ? item.recipeKey() : item.recipeId());
                }
            }
        }

        BigDecimal dayCount = BigDecimal.valueOf(days.size());
        BigDecimal avgKcalDev = sumAbsKcalDeviation.divide(dayCount, 2, RoundingMode.HALF_UP);
        BigDecimal avgMacroDev = hasMacroTargets
                ? sumMacroDeviation.divide(dayCount, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal diversity = totalItems == 0
                ? BigDecimal.ZERO
                : BigDecimal.valueOf(uniqueRecipes.size()).divide(BigDecimal.valueOf(totalItems), 3,
                        RoundingMode.HALF_UP);

        var metrics = new SoftMetrics(avgKcalDev, avgMacroDev, diversity);
        return new ValidationResult(true,
                new ValidatedPlan(explanation, List.copyOf(days), planKcal, planCost, metrics), List.of());
    }

    /**
     * Chuyển đổi JSON đầu ra của AI sang ProposedPlan, từ chối mọi trường lạ như
     * kcal/cost do AI tự chèn.
     */
    private ProposedPlan parseProposedPlan(String json) throws JsonProcessingException {
        JsonNode root = jsonReader.readTree(json);
        requireFields(root, Set.of("explanation", "days"), Set.of("explanation", "days"));
        JsonNode explanationNode = root.path("explanation");
        if (!explanationNode.isTextual()) {
            throw new IllegalArgumentException("explanation must be text");
        }
        JsonNode daysNode = root.path("days");
        if (!daysNode.isArray() || daysNode.isEmpty()) {
            throw new IllegalArgumentException("days must be a non-empty array");
        }

        var days = new ArrayList<ProposedDay>(daysNode.size());
        for (JsonNode dayNode : daysNode) {
            requireFields(dayNode, Set.of("date", "meals"), Set.of("date", "meals"));
            JsonNode dateNode = dayNode.path("date");
            if (!dateNode.isTextual()) {
                throw new IllegalArgumentException("date must be ISO text");
            }
            LocalDate date;
            try {
                date = LocalDate.parse(dateNode.textValue());
            } catch (DateTimeParseException e) {
                throw new IllegalArgumentException("Invalid date: " + dateNode.textValue(), e);
            }
            JsonNode mealsNode = dayNode.path("meals");
            if (!mealsNode.isArray() || mealsNode.isEmpty()) {
                throw new IllegalArgumentException("meals must be a non-empty array");
            }

            var meals = new ArrayList<ProposedMeal>(mealsNode.size());
            for (int m = 0; m < mealsNode.size(); m++) {
                JsonNode mealNode = mealsNode.get(m);
                requireFields(mealNode, Set.of("slot", "items"), Set.of("slot", "sequenceNumber", "items"));
                JsonNode slotNode = mealNode.path("slot");
                if (!slotNode.isTextual()) {
                    throw new IllegalArgumentException("slot must be text");
                }
                MealSlot slot = MealSlot.parse(slotNode.textValue());
                Integer sequence;
                if (mealNode.has("sequenceNumber")) {
                    if (!mealNode.path("sequenceNumber").isIntegralNumber()) {
                        throw new IllegalArgumentException("sequenceNumber must be integer");
                    }
                    sequence = mealNode.path("sequenceNumber").intValue();
                } else {
                    sequence = m + 1;
                }

                JsonNode itemsNode = mealNode.path("items");
                if (!itemsNode.isArray() || itemsNode.isEmpty()) {
                    throw new IllegalArgumentException("items must be a non-empty array");
                }
                var items = new ArrayList<ProposedItem>(itemsNode.size());
                for (JsonNode itemNode : itemsNode) {
                    requireFields(itemNode, Set.of("recipeId", "servings"), Set.of("recipeId", "servings"));
                    JsonNode idNode = itemNode.path("recipeId");
                    if (!idNode.isTextual() || idNode.textValue().length() != 36) {
                        throw new IllegalArgumentException("recipeId must be a 36-char UUID");
                    }
                    UUID recipeId = UUID.fromString(idNode.textValue());
                    JsonNode servingsNode = itemNode.path("servings");
                    if (!servingsNode.isNumber()) {
                        throw new IllegalArgumentException("servings must be numeric");
                    }
                    items.add(new ProposedItem(recipeId, servingsNode.decimalValue()));
                }
                meals.add(new ProposedMeal(slot, sequence, List.copyOf(items)));
            }
            days.add(new ProposedDay(date, List.copyOf(meals)));
        }
        return new ProposedPlan(explanationNode.textValue(), List.copyOf(days));
    }

    private static void requireFields(JsonNode node, Set<String> required, Set<String> allowed) {
        if (!node.isObject()) {
            throw new IllegalArgumentException("Expected JSON object");
        }
        for (String req : required) {
            if (!node.has(req)) {
                throw new IllegalArgumentException("Missing field: " + req);
            }
        }
        node.fieldNames().forEachRemaining(name -> {
            if (!allowed.contains(name)) {
                throw new IllegalArgumentException("Unexpected field: " + name);
            }
        });
    }

    private static Set<String> normalizeSet(Set<String> values) {
        if (values == null || values.isEmpty()) {
            return Set.of();
        }
        var out = new LinkedHashSet<String>(values.size());
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                out.add(value.strip().toUpperCase(Locale.ROOT));
            }
        }
        return out;
    }

    private static BigDecimal relativePercentDiff(BigDecimal actual, BigDecimal target) {
        return actual.subtract(target).abs()
                .divide(target, 6, RoundingMode.HALF_UP)
                .multiply(ONE_HUNDRED);
    }

    private static boolean isPositive(BigDecimal value) {
        return value != null && value.signum() > 0;
    }

    private static BigDecimal round3(BigDecimal value) {
        return value.setScale(3, RoundingMode.HALF_UP);
    }

    private static String formatDecimal(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    private static Violation violation(
            String code,
            Integer dayIndex,
            LocalDate date,
            MealSlot slot,
            UUID recipeId,
            String message) {
        return new Violation(code, dayIndex, date, slot, recipeId, message);
    }

    private static ValidationResult invalidResult(List<Violation> violations) {
        return new ValidationResult(false, null, List.copyOf(violations));
    }
}
