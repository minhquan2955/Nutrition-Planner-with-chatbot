package vn.nutrition.mealplan;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.ObjectReader;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
class MealSuggestion {
    enum Slot { BREAKFAST, LUNCH, DINNER }

    record Item(UUID recipeId, BigDecimal servings, BigDecimal kcal) {}
    record Meal(Slot slot, List<Item> items) {}
    record Plan(String explanation, List<Meal> meals, BigDecimal totalKcal) {}
    record Week(String explanation, List<Plan> days) {}
    record ManualItem(UUID recipeId, BigDecimal servings) {}
    record ManualMeal(Slot slot, List<ManualItem> items) {}

    private final ObjectReader reader;

    MealSuggestion(ObjectMapper json) {
        reader = json.reader()
            .with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .with(DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY)
            .with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    }

    Plan validate(String output, Map<UUID, BigDecimal> catalog, Set<UUID> desserts) {
        require(output != null && output.length() <= 12_000);
        try {
            JsonNode root = reader.readTree(output);
            fields(root, "explanation", "meals");
            String explanation = root.path("explanation").textValue();
            require(explanation != null && !explanation.isBlank() && explanation.length() <= 280);
            var entries = root.path("meals");
            return day(explanation, entries, catalog, desserts);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Malformed meal suggestion", e);
        }
    }

    Week validateWeek(String output, Map<UUID, BigDecimal> catalog, Set<UUID> desserts) {
        require(output != null && output.length() <= 24_000);
        try {
            JsonNode root = reader.readTree(output);
            fields(root, "explanation", "days");
            String explanation = root.path("explanation").textValue();
            require(explanation != null && !explanation.isBlank() && explanation.length() <= 280);
            JsonNode entries = root.path("days");
            require(entries.isArray() && entries.size() == 7);
            var days = new ArrayList<Plan>();
            var dishCombinations = new HashSet<Set<UUID>>();
            for (JsonNode entry : entries) {
                require(entry.isObject() && entry.size() == 1 && entry.has("meals"));
                Plan plan = day(explanation, entry.path("meals"), catalog, desserts);
                var dishes = plan.meals().stream().flatMap(meal -> meal.items().stream())
                    .map(Item::recipeId).collect(Collectors.toSet());
                require(dishCombinations.add(dishes));
                days.add(plan);
            }
            return new Week(explanation.trim(), List.copyOf(days));
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Malformed meal suggestion", e);
        }
    }

    Plan validateManual(List<ManualMeal> input, Map<UUID, BigDecimal> catalog) {
        require(input != null && !input.isEmpty() && input.size() <= Slot.values().length);
        var meals = new EnumMap<Slot, Meal>(Slot.class);
        BigDecimal total = BigDecimal.ZERO;
        for (ManualMeal meal : input) {
            require(meal != null && meal.slot() != null && !meals.containsKey(meal.slot()));
            require(meal.items() != null && !meal.items().isEmpty() && meal.items().size() <= 4);
            var used = new HashSet<UUID>();
            var items = new ArrayList<Item>();
            for (ManualItem entry : meal.items()) {
                require(entry != null);
                Item item = item(entry.recipeId(), entry.servings(), catalog, used);
                items.add(item);
                total = total.add(item.kcal());
            }
            meals.put(meal.slot(), new Meal(meal.slot(), List.copyOf(items)));
        }
        return new Plan("Thực đơn tự lập.", List.copyOf(meals.values()), total);
    }

    private Plan day(String explanation, JsonNode entries, Map<UUID, BigDecimal> catalog, Set<UUID> desserts) {
            var meals = new EnumMap<Slot, Meal>(Slot.class);
            require(entries.isArray() && entries.size() == Slot.values().length);
            BigDecimal total = BigDecimal.ZERO;
            for (JsonNode entry : entries) {
                fields(entry, "slot", "items");
                require(entry.path("slot").isTextual());
                Slot slot = Slot.valueOf(entry.path("slot").textValue());
                require(!meals.containsKey(slot));
                var items = entry.path("items");
                boolean breakfast = slot == Slot.BREAKFAST;
                require(items.isArray() && (breakfast ? items.size() == 2 : items.size() >= 3 && items.size() <= 4));
                var used = new HashSet<UUID>();
                var validated = new ArrayList<Item>();
                for (JsonNode item : items) {
                    fields(item, "recipeId", "servings");
                    var idNode = item.path("recipeId");
                    require(idNode.isTextual() && idNode.textValue().length() == 36);
                    UUID id = UUID.fromString(idNode.textValue());
                    var portion = item.path("servings");
                    require(portion.isNumber());
                    Item validatedItem = item(id, portion.decimalValue(), catalog, used);
                    validated.add(validatedItem);
                    total = total.add(validatedItem.kcal());
                }
                require(breakfast || used.stream().filter(desserts::contains).count() == 1);
                meals.put(slot, new Meal(slot, List.copyOf(validated)));
            }
            return new Plan(explanation.trim(), List.copyOf(meals.values()), total);
    }

    private static Item item(UUID id, BigDecimal servings, Map<UUID, BigDecimal> catalog, Set<UUID> used) {
        require(id != null && used.add(id));
        BigDecimal perServing = catalog.get(id);
        require(perServing != null && servings != null && servings.compareTo(new BigDecimal("0.25")) >= 0
            && servings.compareTo(BigDecimal.valueOf(3)) <= 0 && servings.scale() <= 3);
        return new Item(id, servings, perServing.multiply(servings).setScale(3, RoundingMode.HALF_UP));
    }

    private static void fields(JsonNode object, String first, String second) {
        require(object.isObject() && object.size() == 2 && object.has(first) && object.has(second));
    }

    private static void require(boolean valid) {
        if (!valid) throw new IllegalArgumentException("Invalid meal suggestion");
    }
}
