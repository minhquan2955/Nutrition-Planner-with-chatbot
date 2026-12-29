package vn.nutrition.rag;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.Locale;
import java.util.function.Supplier;
import java.util.regex.Pattern;

@Component
class CatalogChatAnswers {
    private static final String GRAMS = "(?<grams>[1-9][0-9]{0,3}(?:[.,][0-9]{1,2})?) *(?:g|gam)";
    private static final Pattern PORTION = Pattern.compile(
        "(?:(?:" + GRAMS + "|(?<serving>(?:mot|1) (?:to|bat|chen|dia|qua|suat))) )?"
        + "(?<food>[a-z][a-z0-9 ]{0,80}?) (?:co )?(?:bao nhieu|bn) "
        + "(?<nutrient>calo|kcal|calories?|dam|protein|chat beo|fat|carbs?|carbohydrate)[?.!]*");
    private static final Pattern FOLLOW_UP = Pattern.compile("(?:con )?" + GRAMS + "(?: thi sao)?[?.!]*");
    private static final Pattern RICE_SERVING = Pattern.compile(
        "^(?:mot )?khau phan com(?: trang)? (?:nen dung )?bao nhieu(?: gam| g)?[?.!]*$");
    private static final String WHITE_RICE = "Cơm gạo trắng hạt dài";
    private static final String RECIPE_SOURCE = "Nguồn: danh mục thực đơn NutriPlan · ";
    private static final String LOOKUP_SOURCE = "Nguồn tra cứu: ";
    private static final String SAMPLE_PORTION_LOCATOR = "khẩu phần mẫu Phase 1";
    private static final String LEGACY_SAMPLE_SUFFIX = " · " + SAMPLE_PORTION_LOCATOR + ".";

    private final JdbcTemplate db;

    CatalogChatAnswers(JdbcTemplate db) {
        this.db = db;
    }

    String answer(String question, Supplier<String> previousQuestion) {
        String normalized = fold(question);
        if (RICE_SERVING.matcher(normalized).matches()) return riceServing();
        var followUp = FOLLOW_UP.matcher(normalized);
        boolean revised = followUp.matches();
        var portion = PORTION.matcher(revised ? fold(previousQuestion.get()) : normalized);
        if (!portion.matches()) return null;
        String term = switch (portion.group("food").strip()) {
            case "pho bo" -> "pho bo chin";
            case "com", "com trang", "com gao trang", "com gao trang hat dai" -> "com trang";
            case "com lut", "com gao lut" -> "com gao lut";
            default -> portion.group("food").strip();
        };
        String column = switch (portion.group("nutrient")) {
            case "dam", "protein" -> "protein_g";
            case "chat beo", "fat" -> "fat_g";
            case "carb", "carbs", "carbohydrate" -> "carbohydrate_g";
            default -> "kcal";
        };
        var foods = db.query("""
            SELECT name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator FROM food_lookup
            """, (row, index) -> new Food(row.getString("name"), row.getString("preparation_state"), row.getBigDecimal(column),
            row.getString("source_title"), row.getString("source_locator")))
            .stream().filter(food -> fold(food.name()).equals(term)).toList();
        if (foods.size() != 1 || foods.getFirst().per100() == null) return null;
        Food food = foods.getFirst();
        String unit = switch (column) {
            case "protein_g" -> "g đạm";
            case "fat_g" -> "g chất béo";
            case "carbohydrate_g" -> "g carbohydrate";
            default -> "kcal";
        };
        String grams = revised ? followUp.group("grams") : portion.group("grams");
        String basis = number(food.per100()) + " " + unit + " trên 100 g phần ăn được";
        String name = food.name();
        if (food.state() != null && !food.state().equals("Đã chế biến")) {
            name += " (" + food.state().toLowerCase(Locale.ROOT) + ")";
        }
        String reply = name + " có khoảng " + basis + ".";
        if (grams != null) {
            BigDecimal weight = new BigDecimal(grams.replace(',', '.'));
            BigDecimal amount = food.per100().multiply(weight).movePointLeft(2);
            if (weight.compareTo(BigDecimal.valueOf(100)) != 0) {
                reply = "%s g %s có khoảng %s %s (tính theo %s).".formatted(
                    number(weight), name.toLowerCase(Locale.ROOT), number(amount), unit, basis);
            }
        } else if (portion.group("serving") != null) {
            reply += " Phần bạn ăn nặng khoảng bao nhiêu gam để mình tính cho bạn?";
        }
        return reply + "\n\n" + LOOKUP_SOURCE + food.source() + " · " + food.locator() + ".";
    }

    private static String number(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString().replace('.', ',');
    }

    private String riceServing() {
        return db.query("""
            SELECT ri.quantity_g / r.standard_servings AS grams, s.title, r.source_locator
            FROM recipes r JOIN recipe_ingredients ri ON ri.recipe_id=r.id
            JOIN ingredients i ON i.id=ri.ingredient_id
            JOIN data_sources s ON s.id=r.source_id
            WHERE r.name=? AND r.status='ACTIVE' AND i.status='ACTIVE'
            """, (row, index) -> {
            String locator = row.getString("source_locator");
            String source = row.getString("title");
            if (locator != null && !locator.isBlank() && !SAMPLE_PORTION_LOCATOR.equals(locator)) {
                source += " · " + locator;
            }
            return "Trong danh mục NutriPlan, một khẩu phần mẫu cơm trắng là %s g cơm đã nấu chín. "
                .formatted(row.getBigDecimal("grams").stripTrailingZeros().toPlainString())
                + "Đây là định lượng của món mẫu. Lượng cơm phù hợp với bạn còn tùy mục tiêu năng lượng và các món ăn cùng bữa.\n\n"
                + RECIPE_SOURCE + source + ".";
        }, WHITE_RICE).stream().findFirst().orElse(null);
    }

    static Reply readReply(String content) {
        // Existing conversations store catalog provenance as the final paragraph.
        int separator = content.lastIndexOf("\n\n");
        if (separator < 0) return new Reply(content, null);
        String footer = content.substring(separator + 2);
        if (footer.startsWith(RECIPE_SOURCE)) {
            String source = footer.substring("Nguồn: ".length());
            if (source.endsWith(LEGACY_SAMPLE_SUFFIX)) {
                source = source.substring(0, source.length() - LEGACY_SAMPLE_SUFFIX.length()) + ".";
            }
            return new Reply(content.substring(0, separator), source);
        }
        if (footer.startsWith(LOOKUP_SOURCE)) {
            return new Reply(content.substring(0, separator), footer.substring(LOOKUP_SOURCE.length()));
        }
        return new Reply(content, null);
    }

    record Reply(String content, String source) {}

    private static String fold(String value) {
        return Normalizer.normalize(value.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "").replace('đ', 'd').replaceAll("\\s+", " ").strip();
    }

    private record Food(String name, String state, BigDecimal per100, String source, String locator) {}
}
