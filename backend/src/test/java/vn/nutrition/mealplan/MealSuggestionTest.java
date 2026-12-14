package vn.nutrition.mealplan;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MealSuggestionTest {
    private static final UUID RECIPE = UUID.fromString("10000000-0000-0000-0000-000000000001");
    private static final UUID SIDE = new UUID(RECIPE.getMostSignificantBits(), 2);
    private static final UUID DESSERT = new UUID(RECIPE.getMostSignificantBits(), 3);
    private static final UUID OTHER_DESSERT = new UUID(RECIPE.getMostSignificantBits(), 4);
    private static final Set<UUID> DESSERTS = Set.of(DESSERT, OTHER_DESSERT);
    private static final String VALID = """
        {"explanation":"Ba bữa với khẩu phần theo mục tiêu.",
         "meals":[
           {"slot":"BREAKFAST","items":[{"recipeId":"%1$s","servings":1.5},{"recipeId":"%2$s","servings":0.25}]},
           {"slot":"LUNCH","items":[{"recipeId":"%1$s","servings":1},{"recipeId":"%2$s","servings":0.25},{"recipeId":"%3$s","servings":0.25}]},
           {"slot":"DINNER","items":[{"recipeId":"%1$s","servings":0.5},{"recipeId":"%2$s","servings":0.25},{"recipeId":"%3$s","servings":0.25}]}
         ]}
        """.formatted(RECIPE, SIDE, DESSERT);
    private final MealSuggestion validator = new MealSuggestion(new ObjectMapper());
    private final BigDecimal energy = new BigDecimal("321.250");
    private final Map<UUID, BigDecimal> catalog = Map.of(RECIPE, energy, SIDE, energy, DESSERT, energy, OTHER_DESSERT, energy);

    @Test void US06_TC05_totals_are_derived_from_catalog_and_portions() {
        var plan = validator.validate(VALID, catalog, DESSERTS);
        assertThat(plan.totalKcal()).isEqualByComparingTo("1365.315");
        assertThat(plan.meals().getFirst().items().getFirst().kcal()).isEqualByComparingTo("481.875");
    }

    @Test void sevenDayOutputRequiresEverySlotAndDistinctDishCombinations() {
        String day = "{\"meals\":" + VALID.substring(VALID.indexOf('[')).strip();
        String prefix = "{\"explanation\":\"Thực đơn bảy ngày\",\"days\":[";
        var weeklyCatalog = new HashMap<>(catalog);
        var days = IntStream.rangeClosed(5, 11).mapToObj(index -> {
            UUID id = new UUID(RECIPE.getMostSignificantBits(), index);
            weeklyCatalog.put(id, catalog.get(RECIPE));
            return day.replaceFirst(RECIPE.toString(), id.toString());
        }).toList();
        String week = prefix + String.join(",", days) + "]}";
        var result = validator.validateWeek(week, weeklyCatalog, DESSERTS);
        assertThat(result.days()).hasSize(7).allSatisfy(plan -> {
            assertThat(plan.meals()).hasSize(3);
            assertThat(plan.totalKcal()).isEqualByComparingTo("1365.315");
        });
        assertThatThrownBy(() -> validator.validateWeek(week.replace("DINNER", "LUNCH"), weeklyCatalog, DESSERTS))
            .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> validator.validateWeek(prefix + String.join(",", days.subList(0, 6)) + "]}", weeklyCatalog, DESSERTS))
            .isInstanceOf(IllegalArgumentException.class);
        String sameDishes = days.getFirst().replace("1.5", "2.5");
        String duplicate = prefix + String.join(",", days.subList(0, 6)) + "," + sameDishes + "]}";
        assertThatThrownBy(() -> validator.validateWeek(duplicate, weeklyCatalog, DESSERTS))
            .isInstanceOf(IllegalArgumentException.class);
    }

    @Test void US06_rejects_wrong_meal_sizes_and_dessert_counts() {
        String side = ",{\"recipeId\":\"%s\",\"servings\":0.25}".formatted(SIDE);
        String dessert = ",{\"recipeId\":\"%s\",\"servings\":0.25}".formatted(DESSERT);
        assertInvalid(VALID.replaceFirst(Pattern.quote(side), ""));
        assertInvalid(VALID.replaceFirst(Pattern.quote(side), side + dessert));
        assertInvalid(VALID.replace(dessert, ""));
        assertInvalid(VALID.replace(side + dessert, side + dessert +
            ",{\"recipeId\":\"%s\",\"servings\":0.25}".formatted(OTHER_DESSERT)));
        assertThatThrownBy(() -> validator.validate(VALID, catalog, Set.of())).isInstanceOf(IllegalArgumentException.class);
    }

    @ParameterizedTest
    @ValueSource(strings = {"0", "-1", "3.01", "1.1234", "\"1\"", "null"})
    void US06_TC06_rejects_invalid_servings(String value) {
        assertInvalid(VALID.replace("1.5", value));
    }

    @Test void US06_TC06_rejects_unknown_recipe_duplicate_meal_and_unexpected_fields() {
        assertInvalid(VALID.replace(RECIPE.toString(), "20000000-0000-0000-0000-000000000001"));
        assertInvalid(VALID.replace("DINNER", "LUNCH"));
        assertInvalid(VALID.replace("\"servings\":1.5", "\"servings\":1.5,\"kcal\":9"));
        assertInvalid(VALID + "{}");
        assertInvalid(null);
    }

    private void assertInvalid(String output) {
        assertThatThrownBy(() -> validator.validate(output, catalog, DESSERTS)).isInstanceOf(IllegalArgumentException.class);
    }
}
