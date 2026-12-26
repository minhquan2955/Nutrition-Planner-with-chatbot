package vn.nutrition.grocery;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class GroceryService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public record GroceryUsage(
        LocalDate date,
        String mealSlot,
        String recipeName,
        BigDecimal grams
    ) {}

    public record GroceryItem(
        UUID ingredientId,
        String name,
        String preparationState,
        BigDecimal totalGrams,
        List<String> recipeNames,
        List<GroceryUsage> usages
    ) {}

    public record GroceryListResponse(
        LocalDate startDate,
        LocalDate endDate,
        int dayCount,
        int daysCovered,
        int totalItems,
        List<GroceryItem> items
    ) {}

    private final JdbcTemplate db;

    public GroceryService(JdbcTemplate db) {
        this.db = db;
    }

    public GroceryListResponse list(Account account, LocalDate startDateParam, Integer dayCountParam) {
        int dayCount = dayCountParam != null ? dayCountParam : 7;
        if (dayCount < 1 || dayCount > 14) {
            throw ApiException.field("dayCount", "Số ngày tổng hợp đi chợ phải từ 1 đến 14.");
        }
        LocalDate startDate = startDateParam != null
            ? startDateParam
            : LocalDate.now(ZONE).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        LocalDate endDate = startDate.plusDays(dayCount - 1L);

        Integer daysCovered = db.queryForObject("""
            SELECT COUNT(DISTINCT date)::int
            FROM meal_plan_calendar
            WHERE user_id = ? AND date BETWEEN ? AND ? AND saved_day_id IS NOT NULL
            """, Integer.class, account.id(), startDate, endDate);
        int covered = daysCovered != null ? daysCovered : 0;

        record RawRow(UUID ingredientId, String name, String preparationState, LocalDate date, String mealSlot, String recipeName, BigDecimal grams) {}
        List<RawRow> rawRows = db.query("""
            SELECT ing.id AS ingredient_id,
                   ing.name,
                   ing.preparation_state,
                   c.date AS meal_date,
                   m.meal_slot,
                   mpi.recipe_name_snapshot AS recipe_name,
                   SUM(ri.quantity_g * mpi.serving_multiplier / r.standard_servings) AS grams
            FROM meal_plan_calendar c
            JOIN meals m ON m.plan_day_id = c.saved_day_id
            JOIN meal_plan_items mpi ON mpi.meal_id = m.id
            JOIN recipes r ON r.id = mpi.recipe_id
            JOIN recipe_ingredients ri ON ri.recipe_id = r.id
            JOIN ingredients ing ON ing.id = ri.ingredient_id
            WHERE c.user_id = ?
              AND c.date BETWEEN ? AND ?
              AND c.saved_day_id IS NOT NULL
            GROUP BY ing.id, ing.name, ing.preparation_state, c.date, m.sequence_number, m.meal_slot, mpi.recipe_name_snapshot
            ORDER BY ing.name, ing.id, c.date, m.sequence_number, mpi.recipe_name_snapshot
            """, (rs, rowNum) -> new RawRow(
                rs.getObject("ingredient_id", UUID.class),
                rs.getString("name"),
                rs.getString("preparation_state"),
                rs.getObject("meal_date", LocalDate.class),
                rs.getString("meal_slot"),
                rs.getString("recipe_name"),
                rs.getBigDecimal("grams") != null ? rs.getBigDecimal("grams") : BigDecimal.ZERO
            ), account.id(), startDate, endDate);

        class Acc {
            final UUID id;
            final String name;
            final String state;
            BigDecimal total = BigDecimal.ZERO;
            final Set<String> recipes = new LinkedHashSet<>();
            final List<GroceryUsage> usages = new ArrayList<>();
            Acc(UUID id, String name, String state) { this.id = id; this.name = name; this.state = state; }
        }
        Map<UUID, Acc> grouped = new LinkedHashMap<>();
        for (RawRow r : rawRows) {
            Acc acc = grouped.computeIfAbsent(r.ingredientId(), id -> new Acc(id, r.name(), r.preparationState()));
            acc.total = acc.total.add(r.grams());
            acc.recipes.add(r.recipeName());
            acc.usages.add(new GroceryUsage(r.date(), r.mealSlot(), r.recipeName(), r.grams().setScale(1, RoundingMode.HALF_UP)));
        }

        List<GroceryItem> items = grouped.values().stream()
            .map(a -> new GroceryItem(
                a.id,
                a.name,
                a.state,
                a.total.setScale(1, RoundingMode.HALF_UP),
                List.copyOf(a.recipes),
                List.copyOf(a.usages)
            ))
            .toList();

        return new GroceryListResponse(startDate, endDate, dayCount, covered, items.size(), items);
    }
}
