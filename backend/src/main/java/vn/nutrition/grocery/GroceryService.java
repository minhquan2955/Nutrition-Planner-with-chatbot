package vn.nutrition.grocery;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.Array;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

@Service
public class GroceryService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public record GroceryItem(
        UUID ingredientId,
        String name,
        String preparationState,
        BigDecimal totalGrams,
        List<String> recipeNames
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

        List<GroceryItem> items = db.query("""
            SELECT ing.id AS ingredient_id,
                   ing.name,
                   ing.preparation_state,
                   ROUND(SUM(ri.quantity_g * mpi.serving_multiplier / r.standard_servings), 1) AS total_grams,
                   ARRAY_AGG(DISTINCT mpi.recipe_name_snapshot ORDER BY mpi.recipe_name_snapshot) AS recipe_names
            FROM meal_plan_calendar c
            JOIN meals m ON m.plan_day_id = c.saved_day_id
            JOIN meal_plan_items mpi ON mpi.meal_id = m.id
            JOIN recipes r ON r.id = mpi.recipe_id
            JOIN recipe_ingredients ri ON ri.recipe_id = r.id
            JOIN ingredients ing ON ing.id = ri.ingredient_id
            WHERE c.user_id = ?
              AND c.date BETWEEN ? AND ?
              AND c.saved_day_id IS NOT NULL
            GROUP BY ing.id, ing.name, ing.preparation_state
            ORDER BY ing.name, ing.id
            """, (rs, rowNum) -> {
            Array arr = rs.getArray("recipe_names");
            List<String> recipes = arr != null ? Arrays.asList((String[]) arr.getArray()) : List.of();
            BigDecimal grams = rs.getBigDecimal("total_grams");
            return new GroceryItem(
                rs.getObject("ingredient_id", UUID.class),
                rs.getString("name"),
                rs.getString("preparation_state"),
                grams != null ? grams.setScale(1, RoundingMode.HALF_UP) : BigDecimal.ZERO,
                recipes
            );
        }, account.id(), startDate, endDate);

        return new GroceryListResponse(startDate, endDate, dayCount, covered, items.size(), items);
    }
}
