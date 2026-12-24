package vn.nutrition.mealplan;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import vn.nutrition.mealplan.MealPlanValidator.DietType;
import vn.nutrition.mealplan.MealPlanValidator.IngredientSpec;
import vn.nutrition.mealplan.MealPlanValidator.MealSlot;
import vn.nutrition.mealplan.MealPlanValidator.NutrientSpec;
import vn.nutrition.mealplan.MealPlanValidator.ProposedDay;
import vn.nutrition.mealplan.MealPlanValidator.ProposedItem;
import vn.nutrition.mealplan.MealPlanValidator.ProposedMeal;
import vn.nutrition.mealplan.MealPlanValidator.ProposedPlan;
import vn.nutrition.mealplan.MealPlanValidator.RecipeIngredientSpec;
import vn.nutrition.mealplan.MealPlanValidator.RecipeSpec;
import vn.nutrition.mealplan.MealPlanValidator.RecordStatus;
import vn.nutrition.mealplan.MealPlanValidator.ValidationContext;
import vn.nutrition.mealplan.MealPlanValidator.ValidationResult;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class MealPlanValidatorTest {
    private static final LocalDate START = LocalDate.of(2026, 11, 26);

    private static final UUID ING_RICE_KEY = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID ING_BEEF_KEY = UUID.fromString("10000000-0000-0000-0000-000000000002");
    private static final UUID ING_EGG_KEY = UUID.fromString("10000000-0000-0000-0000-000000000003");
    private static final UUID ING_TOFU_KEY = UUID.fromString("10000000-0000-0000-0000-000000000004");
    private static final UUID ING_SHRIMP_KEY = UUID.fromString("10000000-0000-0000-0000-000000000005");
    private static final UUID ING_CORIANDER_KEY = UUID.fromString("10000000-0000-0000-0000-000000000006");

    private static final UUID REC_PHO_BO = UUID.fromString("40000000-0000-0000-0000-000000000001");
    private static final UUID REC_COM_RANG_TRUNG = UUID.fromString("40000000-0000-0000-0000-000000000002");
    private static final UUID REC_DAU_PHU_COM = UUID.fromString("40000000-0000-0000-0000-000000000003");
    private static final UUID REC_BUN_TOM = UUID.fromString("40000000-0000-0000-0000-000000000004");
    private static final UUID REC_COM_RAU_MUI = UUID.fromString("40000000-0000-0000-0000-000000000005");
    private static final UUID REC_INACTIVE = UUID.fromString("40000000-0000-0000-0000-000000000006");
    private static final UUID REC_SNACK_CUSTOM = UUID.fromString("40000000-0000-0000-0000-000000000007");

    private final MealPlanValidator validator = new MealPlanValidator(new ObjectMapper());

    private static IngredientSpec activeIngredient(
        UUID id,
        UUID key,
        String name,
        Set<String> flags,
        String pricePer100g,
        String kcal,
        String protein,
        String carb,
        String fat
    ) {
        return new IngredientSpec(
            id,
            key,
            name,
            RecordStatus.ACTIVE,
            flags,
            pricePer100g == null ? null : new BigDecimal(pricePer100g),
            new NutrientSpec(
                new BigDecimal("100"),
                new BigDecimal(kcal),
                new BigDecimal(protein),
                new BigDecimal(carb),
                new BigDecimal(fat)
            )
        );
    }

    private static Map<UUID, RecipeSpec> sampleCatalog() {
        var rice = activeIngredient(UUID.randomUUID(), ING_RICE_KEY, "Gạo trắng", Set.of(), "3000", "350", "7", "78", "1");
        var beef = activeIngredient(UUID.randomUUID(), ING_BEEF_KEY, "Thịt thăn bò", Set.of(), "25000", "130", "23", "0", "4");
        var egg = activeIngredient(UUID.randomUUID(), ING_EGG_KEY, "Trứng gà", Set.of("EGG"), "6000", "166", "14.8", "0.5", "11.6");
        var tofu = activeIngredient(UUID.randomUUID(), ING_TOFU_KEY, "Đậu phụ trắng", Set.of("SOY"), "4000", "95", "10.9", "0.7", "5.4");
        var shrimp = activeIngredient(UUID.randomUUID(), ING_SHRIMP_KEY, "Tôm sú", Set.of("SHELLFISH"), "30000", "99", "24", "0", "0.3");
        var coriander = activeIngredient(UUID.randomUUID(), ING_CORIANDER_KEY, "Rau mùi", Set.of(), "5000", "23", "2.1", "3.7", "0.5");

        // Phở bò: 200g gạo/bánh + 200g bò cho 2 khẩu phần -> 1 khẩu phần = 480 kcal, 28.000 VND
        var phoBo = new RecipeSpec(
            REC_PHO_BO, REC_PHO_BO, 1, "Phở bò", RecordStatus.ACTIVE,
            Set.of("OMNIVORE"), new BigDecimal("2"), new BigDecimal("600"), null,
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("200")), new RecipeIngredientSpec(beef, new BigDecimal("200")))
        );

        // Cơm trứng: 150g gạo + 100g trứng cho 1 khẩu phần -> 691 kcal, 10.500 VND
        var comTrung = new RecipeSpec(
            REC_COM_RANG_TRUNG, REC_COM_RANG_TRUNG, 1, "Cơm trứng", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN"), new BigDecimal("1"), new BigDecimal("350"), null,
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("150")), new RecipeIngredientSpec(egg, new BigDecimal("100")))
        );

        // Cơm đậu phụ: 150g gạo + 200g đậu phụ cho 1 khẩu phần -> 715 kcal, 12.500 VND
        var dauPhuCom = new RecipeSpec(
            REC_DAU_PHU_COM, REC_DAU_PHU_COM, 1, "Cơm đậu phụ", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"), new BigDecimal("1"), new BigDecimal("400"), null,
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("150")), new RecipeIngredientSpec(tofu, new BigDecimal("200")))
        );

        // Bún tôm: 150g gạo + 200g tôm cho 1 khẩu phần -> 723 kcal, 64.500 VND
        var bunTom = new RecipeSpec(
            REC_BUN_TOM, REC_BUN_TOM, 1, "Bún tôm", RecordStatus.ACTIVE,
            Set.of("OMNIVORE"), new BigDecimal("1"), new BigDecimal("400"), null,
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("150")), new RecipeIngredientSpec(shrimp, new BigDecimal("200")))
        );

        // Cơm rau mùi: kiểm tra loại trừ thực phẩm không thích theo ingredientKey
        var comRauMui = new RecipeSpec(
            REC_COM_RAU_MUI, REC_COM_RAU_MUI, 1, "Cơm rau mùi", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"), new BigDecimal("1"), new BigDecimal("300"), null,
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("150")), new RecipeIngredientSpec(coriander, new BigDecimal("100")))
        );

        var inactiveRecipe = new RecipeSpec(
            REC_INACTIVE, REC_INACTIVE, 1, "Món ngừng bán", RecordStatus.INACTIVE,
            Set.of("OMNIVORE"), new BigDecimal("1"), new BigDecimal("300"), new BigDecimal("10000"),
            List.of(new RecipeIngredientSpec(rice, new BigDecimal("100")))
        );

        // Bữa phụ cấu hình giới hạn khẩu phần riêng: [0.25, 2.0], bước 0.25 -> 190 kcal, 8.000 VND / khẩu phần
        var customSnack = new RecipeSpec(
            REC_SNACK_CUSTOM, REC_SNACK_CUSTOM, 1, "Đậu phụ hấp", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"), new BigDecimal("1"), new BigDecimal("200"), null,
            new BigDecimal("0.25"), new BigDecimal("2.0"), new BigDecimal("0.25"),
            List.of(new RecipeIngredientSpec(tofu, new BigDecimal("200")))
        );

        return Map.of(
            REC_PHO_BO, phoBo,
            REC_COM_RANG_TRUNG, comTrung,
            REC_DAU_PHU_COM, dauPhuCom,
            REC_BUN_TOM, bunTom,
            REC_COM_RAU_MUI, comRauMui,
            REC_INACTIVE, inactiveRecipe,
            REC_SNACK_CUSTOM, customSnack
        );
    }

    private static ValidationContext baseContext(
        int durationDays,
        DietType dietType,
        int mealsPerDay,
        String budget,
        String targetKcal,
        Set<UUID> allergyKeys,
        Set<UUID> dislikedKeys,
        Set<String> excludedFlags
    ) {
        return new ValidationContext(
            true,
            true,
            false,
            false,
            false,
            "",
            START,
            durationDays,
            dietType,
            mealsPerDay,
            new BigDecimal(budget),
            new BigDecimal(targetKcal),
            new BigDecimal("100"),
            new BigDecimal("250"),
            new BigDecimal("60"),
            allergyKeys,
            dislikedKeys,
            excludedFlags
        );
    }

    @Test
    void FR06_TC05_valid_one_day_plan_recalculates_nutrients_cost_and_passes_constraints() {
        var plan = new ProposedPlan("Thực đơn 3 bữa cân đối.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
            ))
        ));
        var ctx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1900", Set.of(), Set.of(), Set.of());

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isTrue();
        assertThat(result.violations()).isEmpty();
        assertThat(result.plan().totalKcal()).isEqualByComparingTo("1886.000");
        assertThat(result.plan().totalCost()).isEqualByComparingTo("51000.000");
        assertThat(result.plan().days()).hasSize(1);
        assertThat(result.plan().days().getFirst().kcalDeviationPercent()).isEqualByComparingTo("-0.74");
        assertThat(result.plan().softMetrics().recipeDiversityRatio()).isEqualByComparingTo("1.000");
    }

    @Test
    void FR06_TC05_rejects_allergen_ingredient_key_and_allergen_flag() {
        var plan = new ProposedPlan("Thực đơn chứa dị nguyên.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
            ))
        ));
        var ctx = baseContext(1, DietType.OMNIVORE, 3, "100000", "1900", Set.of(ING_EGG_KEY), Set.of(), Set.of("EGG"));

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isFalse();
        assertThat(result.plan()).isNull();
        assertThat(result.violations()).extracting(MealPlanValidator.Violation::code)
            .contains("ALLERGEN_VIOLATION", "ALLERGEN_FLAG_VIOLATION");
    }

    @Test
    void FR06_TC07_rejects_plan_exceeding_daily_budget() {
        var plan = new ProposedPlan("Thực đơn vượt ngân sách.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_BUN_TOM, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
            ))
        ));
        var ctx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1900", Set.of(), Set.of(), Set.of());

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isFalse();
        assertThat(result.violations()).extracting(MealPlanValidator.Violation::code)
            .containsExactly("BUDGET_EXCEEDED");
        assertThat(result.formatFeedbackForAi()).contains("BUDGET_EXCEEDED");
    }

    @Test
    void FR06_TC05_rejects_day_total_kcal_outside_plus_minus_5_percent() {
        var plan = new ProposedPlan("Thực đơn thiếu năng lượng.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("0.5")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("0.5")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("0.5"))))
            ))
        ));
        var ctx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1900", Set.of(), Set.of(), Set.of());

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isFalse();
        assertThat(result.violations()).extracting(MealPlanValidator.Violation::code)
            .containsExactly("CALORIE_OUT_OF_RANGE");
    }

    @Test
    void FR06_accepts_exact_5_percent_kcal_boundary_and_rejects_just_beyond() {
        var plan = new ProposedPlan("Biên dưới 5%.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
            ))
        ));
        var passCtx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1985.263", Set.of(), Set.of(), Set.of());
        assertThat(validator.validate(plan, passCtx, sampleCatalog()).valid()).isTrue();

        var failCtx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1985.300", Set.of(), Set.of(), Set.of());
        assertThat(validator.validate(plan, failCtx, sampleCatalog()).valid()).isFalse();
    }

    @Test
    void FR06_enforces_diet_type_disliked_foods_and_serving_step() {
        var plan = new ProposedPlan("Thực đơn không hợp lệ.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RAU_MUI, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.1"))))
            ))
        ));
        var ctx = baseContext(1, DietType.VEGAN, 3, "100000", "1900", Set.of(), Set.of(ING_CORIANDER_KEY), Set.of());

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isFalse();
        assertThat(result.violations()).extracting(MealPlanValidator.Violation::code)
            .contains("DIET_INCOMPATIBLE", "DISLIKED_FOOD_VIOLATION", "INVALID_SERVINGS");
    }

    @Test
    void FR06_validates_7_day_plan_with_4_meals_and_rejects_if_any_day_fails() {
        var validDays = new ArrayList<ProposedDay>();
        for (int i = 0; i < 7; i++) {
            validDays.add(new ProposedDay(START.plusDays(i), List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.MORNING_SNACK, 2, List.of(new ProposedItem(REC_SNACK_CUSTOM, new BigDecimal("0.25")))),
                new ProposedMeal(MealSlot.LUNCH, 3, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 4, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("0.75"))))
            )));
        }
        var ctx = baseContext(7, DietType.VEGETARIAN, 4, "40000", "2000", Set.of(), Set.of(), Set.of());

        ValidationResult validWeek = validator.validate(new ProposedPlan("Thực đơn tuần 4 bữa/ngày.", validDays), ctx, sampleCatalog());
        assertThat(validWeek.valid()).isTrue();
        assertThat(validWeek.plan().days()).hasSize(7);

        var badDays = new ArrayList<>(validDays);
        badDays.set(6, new ProposedDay(START.plusDays(6), List.of(
            new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_INACTIVE, new BigDecimal("1.0")))),
            new ProposedMeal(MealSlot.MORNING_SNACK, 2, List.of(new ProposedItem(REC_SNACK_CUSTOM, new BigDecimal("0.25")))),
            new ProposedMeal(MealSlot.LUNCH, 3, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
            new ProposedMeal(MealSlot.DINNER, 4, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("0.75"))))
        )));
        ValidationResult invalidWeek = validator.validate(new ProposedPlan("Tuần lỗi ngày 7.", badDays), ctx, sampleCatalog());
        assertThat(invalidWeek.valid()).isFalse();
        assertThat(invalidWeek.plan()).isNull();
        assertThat(invalidWeek.violations()).anySatisfy(v -> {
            assertThat(v.dayIndex()).isEqualTo(6);
            assertThat(v.code()).isEqualTo("RECIPE_UNAVAILABLE");
        });
    }

    @Test
    void FR06_rejects_ineligible_profile_and_unresolved_allergies() {
        var plan = new ProposedPlan("Thực đơn.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
            ))
        ));
        var ineligibleCtx = new ValidationContext(
            false, true, false, false, false, "hải sản chưa rõ",
            START, 1, DietType.OMNIVORE, 3, new BigDecimal("60000"), new BigDecimal("1900"),
            null, null, null, Set.of(), Set.of(), Set.of()
        );

        ValidationResult result = validator.validate(plan, ineligibleCtx, sampleCatalog());

        assertThat(result.valid()).isFalse();
        assertThat(result.violations()).extracting(MealPlanValidator.Violation::code)
            .containsExactlyInAnyOrder("INELIGIBLE_PROFILE", "UNRESOLVED_ALLERGIES");
    }

    @Test
    void FR06_TC06_validateJson_rejects_ai_injected_totals_and_malformed_json() {
        String injectedJson = """
            {
              "explanation": "Thực đơn.",
              "days": [
                {
                  "date": "2026-11-26",
                  "meals": [
                    {"slot": "BREAKFAST", "items": [{"recipeId": "%s", "servings": 1.0, "kcal": 9999}]},
                    {"slot": "LUNCH", "items": [{"recipeId": "%s", "servings": 1.0}]},
                    {"slot": "DINNER", "items": [{"recipeId": "%s", "servings": 1.0}]}
                  ]
                }
              ]
            }
            """.formatted(REC_PHO_BO, REC_COM_RANG_TRUNG, REC_DAU_PHU_COM);
        var ctx = baseContext(1, DietType.OMNIVORE, 3, "60000", "1900", Set.of(), Set.of(), Set.of());

        ValidationResult injected = validator.validateJson(injectedJson, ctx, sampleCatalog());
        assertThat(injected.valid()).isFalse();
        assertThat(injected.violations()).extracting(MealPlanValidator.Violation::code)
            .containsExactly("MALFORMED_AI_OUTPUT");

        String validJson = injectedJson.replace(", \"kcal\": 9999", "");
        ValidationResult valid = validator.validateJson(validJson, ctx, sampleCatalog());
        assertThat(valid.valid()).isTrue();
        assertThat(valid.plan().totalKcal()).isEqualByComparingTo("1886.000");
    }

    @Test
    void FR07_FR08_validateDay_checks_single_day_edit_and_blocks_reapply_after_new_allergy() {
        var savedDay = new ProposedDay(START, List.of(
            new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_PHO_BO, new BigDecimal("1.0")))),
            new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_COM_RANG_TRUNG, new BigDecimal("1.0")))),
            new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0"))))
        ));
        var beforeAllergy = baseContext(7, DietType.OMNIVORE, 3, "60000", "1900", Set.of(), Set.of(), Set.of());
        assertThat(validator.validateDay(savedDay, beforeAllergy, sampleCatalog()).valid()).isTrue();

        var afterBeefAllergy = baseContext(7, DietType.OMNIVORE, 3, "60000", "1900", Set.of(ING_BEEF_KEY), Set.of(), Set.of());
        ValidationResult reapply = validator.validateDay(savedDay, afterBeefAllergy, sampleCatalog());
        assertThat(reapply.valid()).isFalse();
        assertThat(reapply.violations()).extracting(MealPlanValidator.Violation::code)
            .contains("ALLERGEN_VIOLATION");
    }

    @Test
    void FR06_uses_recipe_estimated_cost_when_ingredient_price_missing_and_rejects_when_both_missing() {
        var unpricedRice = activeIngredient(UUID.randomUUID(), ING_RICE_KEY, "Gạo chưa có giá", Set.of(), null, "350", "7", "78", "1");
        UUID fallbackId = UUID.fromString("40000000-0000-0000-0000-000000000091");
        var withRecipeCost = new RecipeSpec(
            fallbackId, fallbackId, 1, "Cơm trắng ước tính giá", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"), new BigDecimal("1"), new BigDecimal("200"), new BigDecimal("15000"),
            List.of(new RecipeIngredientSpec(unpricedRice, new BigDecimal("200")))
        );
        UUID missingCostId = UUID.fromString("40000000-0000-0000-0000-000000000092");
        var withoutAnyCost = new RecipeSpec(
            missingCostId, missingCostId, 1, "Cơm thiếu dữ liệu giá", RecordStatus.ACTIVE,
            Set.of("OMNIVORE", "VEGETARIAN", "VEGAN"), new BigDecimal("1"), new BigDecimal("200"), null,
            List.of(new RecipeIngredientSpec(unpricedRice, new BigDecimal("200")))
        );
        var catalog = Map.of(fallbackId, withRecipeCost, missingCostId, withoutAnyCost);
        var ctx = baseContext(1, DietType.VEGAN, 3, "60000", "2100", Set.of(), Set.of(), Set.of());

        var validPlan = new ProposedPlan("Dùng giá công thức.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(fallbackId, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(fallbackId, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(fallbackId, new BigDecimal("1.0"))))
            ))
        ));
        ValidationResult ok = validator.validate(validPlan, ctx, catalog);
        assertThat(ok.valid()).isTrue();
        assertThat(ok.plan().totalCost()).isEqualByComparingTo("45000.000");

        var missingCostPlan = new ProposedPlan("Thiếu giá.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(missingCostId, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(fallbackId, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(fallbackId, new BigDecimal("1.0"))))
            ))
        ));
        ValidationResult fail = validator.validate(missingCostPlan, ctx, catalog);
        assertThat(fail.valid()).isFalse();
        assertThat(fail.violations()).extracting(MealPlanValidator.Violation::code)
            .containsExactly("MISSING_PRICE_DATA");
    }

    @Test
    void FR06_soft_preferences_do_not_reject_valid_plan() {
        var plan = new ProposedPlan("Thực đơn lặp món.", List.of(
            new ProposedDay(START, List.of(
                new ProposedMeal(MealSlot.BREAKFAST, 1, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.LUNCH, 2, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("1.0")))),
                new ProposedMeal(MealSlot.DINNER, 3, List.of(new ProposedItem(REC_DAU_PHU_COM, new BigDecimal("0.75"))))
            ))
        ));
        var ctx = baseContext(1, DietType.VEGAN, 3, "50000", "2000", Set.of(), Set.of(), Set.of());

        ValidationResult result = validator.validate(plan, ctx, sampleCatalog());

        assertThat(result.valid()).isTrue();
        assertThat(result.plan().softMetrics().recipeDiversityRatio()).isEqualByComparingTo("0.333");
        assertThat(result.plan().softMetrics().avgMacroDeviationPercent()).isPositive();
    }
}
