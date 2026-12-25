package vn.nutrition.foodlookup;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.util.List;

@RestController
public class FoodLookupController {
    private final JdbcTemplate db;

    FoodLookupController(JdbcTemplate db) {
        this.db = db;
    }

    public record Food(
        String id,
        String name,
        String preparationState,
        BigDecimal kcalPer100g,
        BigDecimal proteinPer100g,
        BigDecimal fatPer100g,
        BigDecimal carbohydratePer100g,
        String imageUrl
    ) {}

    @GetMapping("/api/v1/food-lookup")
    public List<Food> foods() {
        return db.query("""
            SELECT id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, image_url
            FROM food_lookup
            ORDER BY name, id
            """, (row, index) -> new Food(
                row.getString("id"),
                row.getString("name"),
                row.getString("preparation_state"),
                row.getBigDecimal("kcal"),
                row.getBigDecimal("protein_g"),
                row.getBigDecimal("fat_g"),
                row.getBigDecimal("carbohydrate_g"),
                row.getString("image_url")
            ));
    }
}
