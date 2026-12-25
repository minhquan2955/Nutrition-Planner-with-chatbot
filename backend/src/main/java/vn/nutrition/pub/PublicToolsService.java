package vn.nutrition.pub;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.nutrition.calculation.NutritionCalculator;
import vn.nutrition.common.ApiException;
import vn.nutrition.foodlookup.FoodLookupController;
import vn.nutrition.profile.ProfileInput;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.util.List;

@Service
public class PublicToolsService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    public record CalculatorInput(
        @NotNull(message = "Vui lòng nhập ngày sinh.") LocalDate birthDate,
        @NotNull @Pattern(regexp = "MALE|FEMALE", message = "Vui lòng chọn giới tính dùng cho công thức.") String sexForFormula,
        @NotNull @DecimalMin(value = "0", inclusive = false, message = "Chiều cao phải lớn hơn 0.")
        @DecimalMax(value = "300", message = "Chiều cao vượt miền tính toán 300 cm.") @Digits(integer = 3, fraction = 3) BigDecimal heightCm,
        @NotNull @DecimalMin(value = "0", inclusive = false, message = "Cân nặng phải lớn hơn 0.")
        @DecimalMax(value = "500", message = "Cân nặng vượt miền tính toán 500 kg.") @Digits(integer = 3, fraction = 3) BigDecimal weightKg,
        @NotNull @Pattern(regexp = "SEDENTARY|LIGHT|MODERATE|ACTIVE|VERY_ACTIVE") String activityLevel,
        @NotNull @Pattern(regexp = "MAINTAIN|LOSE|GAIN|MUSCLE") String goal
    ) {}

    public record CalculatorResult(
        boolean adult,
        int age,
        String bmiCategory,
        NutritionCalculator.Metrics metrics,
        String ruleVersion,
        String formulaName,
        String sourceReference
    ) {}

    private record Rule(String version, String formula, String source, JsonNode parameters) {}

    private final JdbcTemplate db;
    private final ObjectMapper json;

    public PublicToolsService(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    public List<FoodLookupController.Food> foods() {
        return db.query("""
            SELECT id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, image_url
            FROM food_lookup
            ORDER BY name, id
            """, (row, index) -> new FoodLookupController.Food(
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

    public CalculatorResult calculate(CalculatorInput input) {
        LocalDate today = LocalDate.now(ZONE);
        int age = Period.between(input.birthDate(), today).getYears();
        if (input.birthDate().isAfter(today) || age > 120) {
            throw ApiException.field("birthDate", "Ngày sinh cần trong quá khứ và tuổi không quá 120.");
        }
        Rule rule = db.queryForObject("SELECT version, formula_name, source_reference, parameters_json FROM nutrition_rule_versions WHERE version='phase1-v1'",
            (rs, n) -> new Rule(
                rs.getString("version"),
                rs.getString("formula_name"),
                rs.getString("source_reference"),
                parse(rs.getString("parameters_json"))
            ));
        if (age < 18) {
            return new CalculatorResult(false, age, null, null, rule.version(), rule.formula(), rule.source());
        }
        ProfileInput profileInput = new ProfileInput(
            0, input.birthDate(), input.sexForFormula(), input.heightCm(), input.weightKg(),
            input.activityLevel(), input.goal()
        );
        NutritionCalculator.Metrics metrics = NutritionCalculator.calculate(profileInput, age, rule.parameters());
        return new CalculatorResult(true, age, classifyBmi(metrics.bmi()), metrics, rule.version(), rule.formula(), rule.source());
    }

    private static String classifyBmi(BigDecimal bmi) {
        if (bmi.compareTo(new BigDecimal("18.5")) < 0) return "Thiếu cân";
        if (bmi.compareTo(new BigDecimal("25.0")) < 0) return "Bình thường";
        if (bmi.compareTo(new BigDecimal("30.0")) < 0) return "Thừa cân";
        return "Béo phì";
    }

    private JsonNode parse(String value) {
        try {
            return json.readTree(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Invalid nutrition rule", e);
        }
    }
}
