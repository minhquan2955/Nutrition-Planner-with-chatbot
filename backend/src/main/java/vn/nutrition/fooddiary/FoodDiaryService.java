package vn.nutrition.fooddiary;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class FoodDiaryService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal MAX_QTY = BigDecimal.valueOf(5000);

    public enum MealSlot { BREAKFAST, LUNCH, DINNER, SNACK }
    public enum SourceType { FOOD_LOOKUP, MEAL_PLAN }
    public enum Unit { GRAM, SERVING }

    public record Totals(BigDecimal kcal, BigDecimal proteinG, BigDecimal carbohydrateG, BigDecimal fatG) {
        static Totals zero() {
            return new Totals(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP),
                BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
        }
    }

    public record Entry(
        UUID id,
        LocalDate entryDate,
        MealSlot mealSlot,
        SourceType sourceType,
        String foodLookupId,
        UUID recipeId,
        String itemName,
        String imageUrl,
        Unit unit,
        BigDecimal quantityValue,
        BigDecimal kcal,
        BigDecimal proteinG,
        BigDecimal carbohydrateG,
        BigDecimal fatG,
        String note
    ) {}

    public record DayDiary(LocalDate date, int entryCount, Totals totals, List<Entry> entries) {}

    public record DaySummary(LocalDate date, int entryCount, Totals totals) {}

    public record SummaryResponse(LocalDate startDate, LocalDate endDate, int days, List<DaySummary> series) {}

    public record CreateFoodEntryRequest(
        LocalDate date,
        MealSlot mealSlot,
        String foodLookupId,
        BigDecimal quantityGrams,
        String note
    ) {}

    public record ImportMealPlanRequest(LocalDate date, MealSlot mealSlot) {}

    public record UpdateEntryRequest(
        MealSlot mealSlot,
        BigDecimal quantityValue,
        String note
    ) {}

    private record FoodLookupRow(String id, String name, String imageUrl, BigDecimal kcal, BigDecimal proteinG,
                                 BigDecimal carbohydrateG, BigDecimal fatG) {}

    private record MealPlanImportRow(String mealSlot, UUID recipeId, String recipeName,
                                     BigDecimal servingMultiplier, BigDecimal kcal,
                                     BigDecimal proteinG, BigDecimal carbohydrateG, BigDecimal fatG) {}

    private final JdbcTemplate db;

    public FoodDiaryService(JdbcTemplate db) {
        this.db = db;
    }

    public DayDiary day(Account account, LocalDate date) {
        LocalDate targetDate = date != null ? date : LocalDate.now(ZONE);
        List<Entry> entries = db.query("""
            SELECT id, entry_date, meal_slot, source_type, food_lookup_id, recipe_id,
                   item_name, image_url, unit, quantity_value, kcal, protein_g, carbohydrate_g, fat_g, note
            FROM food_diary_entries
            WHERE user_id = ? AND entry_date = ?
            ORDER BY CASE meal_slot
                         WHEN 'BREAKFAST' THEN 1
                         WHEN 'LUNCH' THEN 2
                         WHEN 'DINNER' THEN 3
                         ELSE 4
                     END, created_at, id
            """, FoodDiaryService::mapEntry, account.id(), targetDate);
        return new DayDiary(targetDate, entries.size(), sumTotals(entries), entries);
    }

    public SummaryResponse summary(Account account, LocalDate endDate, Integer daysParam) {
        LocalDate end = endDate != null ? endDate : LocalDate.now(ZONE);
        int days = daysParam != null ? daysParam : 7;
        if (days < 1 || days > 90) {
            throw ApiException.field("days", "Số ngày tổng hợp phải từ 1 đến 90.");
        }
        LocalDate start = end.minusDays(days - 1L);
        Map<LocalDate, DaySummary> byDate = new LinkedHashMap<>();
        for (int i = 0; i < days; i++) {
            LocalDate d = start.plusDays(i);
            byDate.put(d, new DaySummary(d, 0, Totals.zero()));
        }
        db.query("""
            SELECT entry_date,
                   COUNT(*)::int AS entry_count,
                   COALESCE(SUM(kcal), 0) AS kcal,
                   COALESCE(SUM(protein_g), 0) AS protein_g,
                   COALESCE(SUM(carbohydrate_g), 0) AS carbohydrate_g,
                   COALESCE(SUM(fat_g), 0) AS fat_g
            FROM food_diary_entries
            WHERE user_id = ? AND entry_date BETWEEN ? AND ?
            GROUP BY entry_date
            ORDER BY entry_date
            """, rs -> {
            LocalDate d = rs.getObject("entry_date", LocalDate.class);
            byDate.put(d, new DaySummary(d, rs.getInt("entry_count"), new Totals(
                scale2(rs.getBigDecimal("kcal")),
                scale2(rs.getBigDecimal("protein_g")),
                scale2(rs.getBigDecimal("carbohydrate_g")),
                scale2(rs.getBigDecimal("fat_g"))
            )));
        }, account.id(), start, end);
        return new SummaryResponse(start, end, days, new ArrayList<>(byDate.values()));
    }

    @Transactional
    public Entry addFromFoodLookup(Account account, CreateFoodEntryRequest req) {
        if (req == null) throw new ApiException(400, "VALIDATION_ERROR", "Thiếu dữ liệu món ăn.");
        LocalDate date = req.date() != null ? req.date() : LocalDate.now(ZONE);
        if (req.mealSlot() == null) throw ApiException.field("mealSlot", "Vui lòng chọn bữa ăn.");
        if (req.foodLookupId() == null || req.foodLookupId().isBlank()) {
            throw ApiException.field("foodLookupId", "Vui lòng chọn thực phẩm từ danh mục.");
        }
        BigDecimal grams = validateQuantity(req.quantityGrams(), "quantityGrams");
        String note = normalizeNote(req.note());

        FoodLookupRow food = findFoodLookup(req.foodLookupId().trim());
        if (food == null) {
            throw new ApiException(404, "FOOD_NOT_FOUND", "Không tìm thấy thực phẩm trong danh mục tra cứu.");
        }

        BigDecimal factor = grams.divide(HUNDRED, 6, RoundingMode.HALF_UP);
        BigDecimal kcal = scale2(food.kcal().multiply(factor));
        BigDecimal protein = scale2(food.proteinG().multiply(factor));
        BigDecimal carb = scale2(food.carbohydrateG().multiply(factor));
        BigDecimal fat = scale2(food.fatG().multiply(factor));

        UUID id = UUID.randomUUID();
        db.update("""
            INSERT INTO food_diary_entries (
                id, user_id, entry_date, meal_slot, source_type, food_lookup_id, recipe_id,
                item_name, image_url, unit, quantity_value, kcal, protein_g, carbohydrate_g, fat_g, note
            ) VALUES (?, ?, ?, ?, 'FOOD_LOOKUP', ?, NULL, ?, ?, 'GRAM', ?, ?, ?, ?, ?, ?)
            """, id, account.id(), date, req.mealSlot().name(), food.id(), food.name(), food.imageUrl(),
            grams.setScale(3, RoundingMode.HALF_UP), kcal, protein, carb, fat, note);

        return new Entry(id, date, req.mealSlot(), SourceType.FOOD_LOOKUP, food.id(), null,
            food.name(), food.imageUrl(), Unit.GRAM, grams.setScale(3, RoundingMode.HALF_UP),
            kcal, protein, carb, fat, note);
    }

    @Transactional
    public DayDiary importFromMealPlan(Account account, ImportMealPlanRequest req) {
        LocalDate date = req != null && req.date() != null ? req.date() : LocalDate.now(ZONE);
        MealSlot slotFilter = req != null ? req.mealSlot() : null;

        List<UUID> savedDayIds = db.query("""
            SELECT saved_day_id FROM meal_plan_calendar
            WHERE user_id = ? AND date = ? AND saved_day_id IS NOT NULL
            """, (rs, n) -> rs.getObject("saved_day_id", UUID.class), account.id(), date);
        if (savedDayIds.isEmpty()) {
            throw new ApiException(404, "MEAL_PLAN_NOT_FOUND", "Chưa có thực đơn đã lưu cho ngày này để ghi nhanh.");
        }
        UUID savedDayId = savedDayIds.getFirst();

        String sql = """
            SELECT m.meal_slot, i.recipe_id, i.recipe_name_snapshot, i.serving_multiplier, i.kcal,
                   COALESCE(rm.protein_per_serving, 0) * i.serving_multiplier AS protein_g,
                   COALESCE(rm.carb_per_serving, 0) * i.serving_multiplier AS carbohydrate_g,
                   COALESCE(rm.fat_per_serving, 0) * i.serving_multiplier AS fat_g
            FROM meals m
            JOIN meal_plan_items i ON i.meal_id = m.id
            LEFT JOIN (
                SELECT r.id AS recipe_id,
                       SUM(n.protein_g * ri.quantity_g / n.basis_grams) / r.standard_servings AS protein_per_serving,
                       SUM(n.carbohydrate_g * ri.quantity_g / n.basis_grams) / r.standard_servings AS carb_per_serving,
                       SUM(n.fat_g * ri.quantity_g / n.basis_grams) / r.standard_servings AS fat_per_serving
                FROM recipes r
                JOIN recipe_ingredients ri ON ri.recipe_id = r.id
                JOIN nutrient_values n ON n.ingredient_id = ri.ingredient_id
                GROUP BY r.id, r.standard_servings
            ) rm ON rm.recipe_id = i.recipe_id
            WHERE m.plan_day_id = ?
            """ + (slotFilter != null ? " AND m.meal_slot = ? " : "") + """
            ORDER BY m.sequence_number, i.sequence_number
            """;

        List<MealPlanImportRow> rows = slotFilter != null
            ? db.query(sql, FoodDiaryService::mapImportRow, savedDayId, slotFilter.name())
            : db.query(sql, FoodDiaryService::mapImportRow, savedDayId);

        if (rows.isEmpty()) {
            throw new ApiException(404, "MEAL_PLAN_NOT_FOUND", "Không có món ăn nào trong thực đơn đã lưu cho lựa chọn này.");
        }

        // Replace previous quick-logged MEAL_PLAN entries for the same date/slot while preserving manual FOOD_LOOKUP entries.
        if (slotFilter != null) {
            db.update("""
                DELETE FROM food_diary_entries
                WHERE user_id = ? AND entry_date = ? AND source_type = 'MEAL_PLAN' AND meal_slot = ?
                """, account.id(), date, slotFilter.name());
        } else {
            db.update("""
                DELETE FROM food_diary_entries
                WHERE user_id = ? AND entry_date = ? AND source_type = 'MEAL_PLAN'
                """, account.id(), date);
        }

        for (MealPlanImportRow row : rows) {
            MealSlot slot = MealSlot.valueOf(row.mealSlot());
            BigDecimal qty = row.servingMultiplier().setScale(3, RoundingMode.HALF_UP);
            db.update("""
                INSERT INTO food_diary_entries (
                    id, user_id, entry_date, meal_slot, source_type, food_lookup_id, recipe_id,
                    item_name, image_url, unit, quantity_value, kcal, protein_g, carbohydrate_g, fat_g, note
                ) VALUES (?, ?, ?, ?, 'MEAL_PLAN', NULL, ?, ?, NULL, 'SERVING', ?, ?, ?, ?, ?, ?)
                """, UUID.randomUUID(), account.id(), date, slot.name(), row.recipeId(), row.recipeName(),
                qty, scale2(row.kcal()), scale2(row.proteinG()), scale2(row.carbohydrateG()), scale2(row.fatG()),
                "Ghi nhanh từ thực đơn đã lưu");
        }
        return day(account, date);
    }

    @Transactional
    public Entry update(Account account, UUID id, UpdateEntryRequest req) {
        if (req == null) throw new ApiException(400, "VALIDATION_ERROR", "Thiếu dữ liệu cập nhật.");
        Entry existing = findOwned(account.id(), id);
        if (existing == null) {
            throw new ApiException(404, "DIARY_ENTRY_NOT_FOUND", "Không tìm thấy bản ghi nhật ký ăn uống.");
        }

        MealSlot newSlot = req.mealSlot() != null ? req.mealSlot() : existing.mealSlot();
        BigDecimal newQty = req.quantityValue() != null
            ? validateQuantity(req.quantityValue(), "quantityValue")
            : existing.quantityValue();
        String newNote = req.note() != null ? normalizeNote(req.note()) : existing.note();

        BigDecimal kcal = existing.kcal();
        BigDecimal protein = existing.proteinG();
        BigDecimal carb = existing.carbohydrateG();
        BigDecimal fat = existing.fatG();

        if (newQty.compareTo(existing.quantityValue()) != 0) {
            FoodLookupRow food = existing.foodLookupId() != null ? findFoodLookup(existing.foodLookupId()) : null;
            if (food != null && existing.unit() == Unit.GRAM) {
                BigDecimal factor = newQty.divide(HUNDRED, 6, RoundingMode.HALF_UP);
                kcal = scale2(food.kcal().multiply(factor));
                protein = scale2(food.proteinG().multiply(factor));
                carb = scale2(food.carbohydrateG().multiply(factor));
                fat = scale2(food.fatG().multiply(factor));
            } else {
                BigDecimal ratio = newQty.divide(existing.quantityValue(), 6, RoundingMode.HALF_UP);
                kcal = scale2(existing.kcal().multiply(ratio));
                protein = scale2(existing.proteinG().multiply(ratio));
                carb = scale2(existing.carbohydrateG().multiply(ratio));
                fat = scale2(existing.fatG().multiply(ratio));
            }
        }

        BigDecimal scaledQty = newQty.setScale(3, RoundingMode.HALF_UP);
        db.update("""
            UPDATE food_diary_entries
            SET meal_slot = ?, quantity_value = ?, kcal = ?, protein_g = ?, carbohydrate_g = ?, fat_g = ?,
                note = ?, updated_at = clock_timestamp()
            WHERE id = ? AND user_id = ?
            """, newSlot.name(), scaledQty, kcal, protein, carb, fat, newNote, id, account.id());

        return new Entry(existing.id(), existing.entryDate(), newSlot, existing.sourceType(),
            existing.foodLookupId(), existing.recipeId(), existing.itemName(), existing.imageUrl(),
            existing.unit(), scaledQty, kcal, protein, carb, fat, newNote);
    }

    @Transactional
    public void delete(Account account, UUID id) {
        int deleted = db.update("DELETE FROM food_diary_entries WHERE id = ? AND user_id = ?", id, account.id());
        if (deleted == 0) {
            throw new ApiException(404, "DIARY_ENTRY_NOT_FOUND", "Không tìm thấy bản ghi nhật ký ăn uống.");
        }
    }

    private Entry findOwned(UUID userId, UUID id) {
        return db.query("""
            SELECT id, entry_date, meal_slot, source_type, food_lookup_id, recipe_id,
                   item_name, image_url, unit, quantity_value, kcal, protein_g, carbohydrate_g, fat_g, note
            FROM food_diary_entries
            WHERE id = ? AND user_id = ?
            """, FoodDiaryService::mapEntry, id, userId).stream().findFirst().orElse(null);
    }

    private FoodLookupRow findFoodLookup(String id) {
        return db.query("""
            SELECT id, name, image_url, kcal, protein_g, carbohydrate_g, fat_g
            FROM food_lookup
            WHERE id = ?
            """, (rs, n) -> new FoodLookupRow(
            rs.getString("id"),
            rs.getString("name"),
            rs.getString("image_url"),
            rs.getBigDecimal("kcal"),
            rs.getBigDecimal("protein_g"),
            rs.getBigDecimal("carbohydrate_g"),
            rs.getBigDecimal("fat_g")
        ), id).stream().findFirst().orElse(null);
    }

    private static BigDecimal validateQuantity(BigDecimal value, String field) {
        if (value == null || value.compareTo(BigDecimal.ZERO) <= 0 || value.compareTo(MAX_QTY) > 0) {
            throw ApiException.field(field, "Khẩu phần phải lớn hơn 0 và không vượt quá 5000.");
        }
        return value;
    }

    private static String normalizeNote(String note) {
        if (note == null) return null;
        String trimmed = note.trim();
        if (trimmed.isEmpty()) return null;
        if (trimmed.length() > 280) {
            throw ApiException.field("note", "Ghi chú không vượt quá 280 ký tự.");
        }
        return trimmed;
    }

    private static Totals sumTotals(List<Entry> entries) {
        BigDecimal kcal = BigDecimal.ZERO;
        BigDecimal protein = BigDecimal.ZERO;
        BigDecimal carb = BigDecimal.ZERO;
        BigDecimal fat = BigDecimal.ZERO;
        for (Entry e : entries) {
            kcal = kcal.add(e.kcal());
            protein = protein.add(e.proteinG());
            carb = carb.add(e.carbohydrateG());
            fat = fat.add(e.fatG());
        }
        return new Totals(scale2(kcal), scale2(protein), scale2(carb), scale2(fat));
    }

    private static BigDecimal scale2(BigDecimal value) {
        return (value == null ? BigDecimal.ZERO : value).setScale(2, RoundingMode.HALF_UP);
    }

    private static Entry mapEntry(ResultSet rs, int rowNum) throws SQLException {
        return new Entry(
            rs.getObject("id", UUID.class),
            rs.getObject("entry_date", LocalDate.class),
            MealSlot.valueOf(rs.getString("meal_slot")),
            SourceType.valueOf(rs.getString("source_type")),
            rs.getString("food_lookup_id"),
            rs.getObject("recipe_id", UUID.class),
            rs.getString("item_name"),
            rs.getString("image_url"),
            Unit.valueOf(rs.getString("unit")),
            rs.getBigDecimal("quantity_value"),
            rs.getBigDecimal("kcal"),
            rs.getBigDecimal("protein_g"),
            rs.getBigDecimal("carbohydrate_g"),
            rs.getBigDecimal("fat_g"),
            rs.getString("note")
        );
    }

    private static MealPlanImportRow mapImportRow(ResultSet rs, int rowNum) throws SQLException {
        return new MealPlanImportRow(
            rs.getString("meal_slot"),
            rs.getObject("recipe_id", UUID.class),
            rs.getString("recipe_name_snapshot"),
            rs.getBigDecimal("serving_multiplier"),
            rs.getBigDecimal("kcal"),
            rs.getBigDecimal("protein_g"),
            rs.getBigDecimal("carbohydrate_g"),
            rs.getBigDecimal("fat_g")
        );
    }
}
