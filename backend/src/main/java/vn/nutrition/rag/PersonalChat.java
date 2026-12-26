package vn.nutrition.rag;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;
import vn.nutrition.mealplan.MealPlans;
import vn.nutrition.profile.ProfileService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Component
class PersonalChat {
    enum Topic {
        WATER, WEIGHT, SLEEP, STEPS, ENERGY, METRICS, PROFILE, INTAKE, MENU, SUGGESTION, ADVICE;

        boolean diary() {
            return switch (this) {
                case WATER, WEIGHT, SLEEP, STEPS, ENERGY, METRICS -> true;
                default -> false;
            };
        }
    }

    record Lookup(Topic topic, LocalDate date, int days) {
        Lookup(Topic topic, LocalDate date) { this(topic, date, 1); }

        String context() { return topic + ":" + date + (days == 1 ? "" : ":" + days); }
    }
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu");
    private static final Pattern RELATIVE = Pattern.compile(
        "\\b(hom kia|hom qua|hom nay|ngay mai|mai kia|ngay kia|mai|nay|qua)\\b");
    private static final Map<String, String> SLOTS = Map.of(
        "BREAKFAST", "Sáng", "LUNCH", "Trưa", "DINNER", "Tối", "SNACK", "Bữa phụ");

    private final JdbcTemplate db;
    private final MealPlans plans;
    private final ProfileService profiles;

    PersonalChat(JdbcTemplate db, MealPlans plans, ProfileService profiles) {
        this.db = db;
        this.plans = plans;
        this.profiles = profiles;
    }

    // Match whole read requests only. Leave mixed, medical and creation requests to the router.
    static Lookup recognize(String key, String previous, LocalDate today) {
        if (key.length() > 180) return null;
        key = key.replace("ngay hom ", "hom ");
        if (key.matches("(?:phan tich|danh gia) (?:cac chi so (?:trong )?)?ho so(?: dinh duong)?(?: cua (?:toi|minh))?"))
            return new Lookup(Topic.PROFILE, today);
        var analysis = MetricAnalysis.recognize(key, previous, today);
        if (analysis != null) return analysis;
        var matcher = RELATIVE.matcher(key);
        LocalDate date = today;
        boolean explicit = matcher.find();
        if (explicit) {
            date = today.plusDays(switch (matcher.group()) {
                case "hom kia" -> -2;
                case "hom qua", "qua" -> -1;
                case "ngay mai", "mai" -> 1;
                case "ngay kia", "mai kia" -> 2;
                default -> 0;
            });
            if (matcher.find()) return null;
            key = matcher.replaceFirst("").strip().replaceAll(" +", " ");
        }
        String text = key.replaceFirst("^(?:con |y minh la |cho (?:minh|toi) (?:xem |biet )?|xem )", "")
            .replaceFirst(" (?:nhe|nha|a|thi sao)$", "").strip();
        if (text.matches("(?:goi y|thuc don|menu) (?:vua tao|vua de xuat|trong chat)(?: co gi| co mon gi)?")) {
            if (!explicit && previous.startsWith("SUGGESTION:")) date = LocalDate.parse(previous.substring("SUGGESTION:".length()));
            return new Lookup(Topic.SUGGESTION, date);
        }
        if (previous.contains(":")) {
            String[] parts = previous.split(":");
            var topic = Topic.valueOf(parts[0]);
            boolean menu = topic == Topic.MENU || topic == Topic.SUGGESTION || topic == Topic.ADVICE;
            if (explicit && topic != Topic.PROFILE && text.matches("|con|thi sao|y minh la"))
                return new Lookup(topic, date);
            if (menu && text.matches("(?:bua )?(?:sang|trua|toi)(?: an gi)?|ngay do|co mon gi|bao nhieu (?:kcal|calo)"))
                return new Lookup(topic == Topic.ADVICE ? Topic.MENU : topic, explicit ? date : LocalDate.parse(parts[1]));
        }
        String person = "(?:(?:minh|toi|em|to) )?";
        if (text.matches("(?:minh |toi )?(?:con )?(?:thieu|can uong them) (?:bao nhieu|bn)(?: ml| lit)? nuoc(?: nua)?"))
            return new Lookup(Topic.WATER, date);
        if (text.matches(person + "(?:da )?uong (?:duoc )?(?:bao nhieu|bn|may)(?: ml| lit)? nuoc(?: roi| chua)?"
                + "|(?:luong )?nuoc (?:minh |toi )?(?:da )?uong(?: duoc)?(?: bao nhieu)?(?: roi)?"))
            return new Lookup(Topic.WATER, date);
        if (text.matches("(?:thuc don|menu|lich an)(?: da luu| hien tai)?(?: cua (?:toi|minh))?(?: la gi| co gi| co mon gi| gom nhung mon gi| an gi| the nao)?"
                + "|(?:sang|trua|toi|bua sang|bua trua|bua toi) " + person + "an gi")
                || explicit && text.matches(person + "an gi"))
            return new Lookup(Topic.MENU, date);
        if (text.matches(person + "da an (?:gi|bao nhieu (?:kcal|calo))(?: roi)?|(?:nhat ky an uong|thuc nap)(?: cua (?:toi|minh))?"))
            return new Lookup(Topic.INTAKE, date);
        if (text.matches("(?:chi so|can nang|nhat ky suc khoe)(?: da ghi)?(?: cua (?:toi|minh))?(?: la bao nhieu)?")
                && (explicit || text.contains("ghi") || text.contains("nhat ky")))
            return new Lookup(text.startsWith("can nang") ? Topic.WEIGHT : Topic.METRICS, date);
        if (!explicit && text.matches("(?:ho so|profile|bmi|tdee|can nang|chieu cao|chi so|muc tieu)(?: dinh duong)? (?:cua )?(?:minh|toi)(?: la gi| la bao nhieu| bao nhieu)?"))
            return new Lookup(Topic.PROFILE, today);
        if (text.matches("tu van (?:thuc don|menu)(?: moi)?(?: cho (?:toi|minh))?"))
            return new Lookup(Topic.ADVICE, date);
        return null;
    }

    private static String mealSlot(String message) {
        String text = message.toLowerCase(java.util.Locale.ROOT);
        boolean morning = text.matches("(?s).*\\b(?:sáng|sang)\\b.*");
        boolean lunch = text.matches("(?s).*\\b(?:trưa|trua)\\b.*");
        boolean dinner = text.matches("(?s).*\\b(?:tối|bua toi|bữa toi|con toi)\\b.*");
        if ((morning ? 1 : 0) + (lunch ? 1 : 0) + (dinner ? 1 : 0) != 1) return null;
        return morning ? "BREAKFAST" : lunch ? "LUNCH" : "DINNER";
    }

    String answer(Account account, UUID conversation, Lookup lookup, String message) {
        var date = lookup.date();
        var owner = account.id();
        return switch (lookup.topic()) {
            case WATER, WEIGHT, SLEEP, STEPS, ENERGY, METRICS -> MetricAnalysis.answer(db, account.id(), lookup,
                () -> profile(account));
            case PROFILE -> profileSummary(profile(account));
            case INTAKE -> intake(owner, date);
            case MENU, ADVICE -> menu(account, date, lookup.topic() == Topic.ADVICE, mealSlot(message));
            case SUGGESTION -> suggestion(owner, conversation, date, mealSlot(message));
        };
    }

    private ProfileService.View profile(Account account) {
        try {
            return profiles.get(account);
        } catch (ApiException e) {
            if (!"PROFILE_NOT_FOUND".equals(e.code)) throw e;
            return null;
        }
    }

    static String number(BigDecimal n) {
        return n.stripTrailingZeros().toPlainString().replace('.', ',');
    }

    private static String profileSummary(ProfileService.View view) {
        if (view == null) return "Bạn chưa có hồ sơ dinh dưỡng. Hãy nhập thông tin trong mục Chỉ số.";
        var p = view.profile();
        String goal = switch (p.goal()) {
            case "LOSE" -> "giảm cân";
            case "GAIN" -> "tăng cân";
            case "MUSCLE" -> "tăng cơ";
            default -> "duy trì cân nặng";
        };
        String activity = switch (p.activityLevel()) {
            case "LIGHT" -> "vận động nhẹ";
            case "MODERATE" -> "vận động vừa";
            case "ACTIVE" -> "vận động nhiều";
            case "VERY_ACTIVE" -> "vận động rất nhiều";
            default -> "ít vận động";
        };
        String summary = "Hồ sơ hiện tại của bạn ghi " + number(p.heightCm()) + " cm, " + number(p.weightKg())
            + " kg, " + activity + ". Mục tiêu " + goal + (p.targetWeightKg() == null ? "" : " (" + number(p.targetWeightKg()) + " kg)") + ".";
        var m = view.metrics();
        if (m == null) return summary + " Chưa có chỉ số ước tính.";
        var energyGap = m.targetKcal().subtract(m.tdee());
        String comparison = energyGap.signum() == 0 ? "bằng TDEE" :
            (energyGap.signum() > 0 ? "cao hơn" : "thấp hơn") + " TDEE " + number(energyGap.abs()) + " kcal";
        if (p.targetWeightKg() != null) {
            var weightGap = p.weightKg().subtract(p.targetWeightKg());
            summary += weightGap.signum() == 0 ? " Cân nặng hiện tại bằng mục tiêu."
                : " Cân nặng hiện tại " + (weightGap.signum() > 0 ? "cao hơn" : "thấp hơn")
                    + " mục tiêu " + number(weightGap.abs()) + " kg.";
        }
        return summary + "\nBMI " + number(m.bmi()) + ", BMR " + number(m.estimatedBmr()) + " kcal, TDEE "
            + number(m.tdee()) + " kcal. Mục tiêu ước tính mỗi ngày " + number(m.targetKcal()) + " kcal, "
            + number(m.proteinG()) + " g đạm, " + number(m.carbohydrateG()) + " g carbohydrate, "
            + number(m.fatG()) + " g chất béo và " + number(m.waterMl()) + " ml nước."
            + "\nMức năng lượng mục tiêu " + comparison + ". TDEE là năng lượng tiêu hao ước tính mỗi ngày.";
    }

    private String intake(UUID owner, LocalDate date) {
        return db.query("""
            SELECT sum(kcal), sum(protein_g), sum(carbohydrate_g), sum(fat_g),
                   string_agg(item_name, ', ' ORDER BY created_at, id)
            FROM food_diary_entries WHERE user_id=? AND entry_date=?
            """, rs -> {
                rs.next();
                String label = date.format(DATE);
                if (rs.getBigDecimal(1) == null) return "Ngày " + label + " chưa có món nào trong nhật ký ăn uống.";
                return "Thực nạp đã ghi ngày " + label + " gồm " + rs.getString(5) + ". Tổng " + number(rs.getBigDecimal(1)) + " kcal, "
                    + number(rs.getBigDecimal(2)) + " g đạm, " + number(rs.getBigDecimal(3)) + " g carbohydrate và "
                    + number(rs.getBigDecimal(4)) + " g chất béo.";
            }, owner, date);
    }

    private String menu(Account account, LocalDate date, boolean advice, String slot) {
        var days = plans.calendar(account.id(), date, 1);
        String label = date.format(DATE);
        String reply = "Bạn chưa lưu thực đơn ngày " + label + ".";
        if (!days.isEmpty()) {
            var day = days.getFirst();
            reply = describe("Thực đơn đã lưu", day.saved().day(), slot);
            if (day.candidate() != null) reply += "\n\n" + describe("Đề xuất chờ so sánh", day.candidate().day(), slot);
        }
        if (!advice) return reply;
        var view = profile(account);
        reply += "\n\n" + profileSummary(view);
        if (view == null || view.metrics() == null) return reply;
        if (!days.isEmpty()) {
            var delta = days.getFirst().saved().day().totalKcal().subtract(view.metrics().targetKcal());
            reply += "\nThực đơn đã lưu " + (delta.signum() == 0 ? "khớp với" :
                (delta.signum() > 0 ? "cao hơn " : "thấp hơn ") + number(delta.abs()) + " kcal so với")
                + " mục tiêu hiện tại.";
        }
        if (date.isBefore(LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")))) return reply;
        return reply + "\nĐể nhận phương án mới theo hồ sơ, hãy nhắn “Tạo thực đơn ngày " + label
            + "”. Gợi ý chưa kiểm tra dị ứng, món loại trừ hay ngân sách.";
    }

    private String suggestion(UUID owner, UUID conversation, LocalDate date, String slot) {
        var ids = db.queryForList("""
            SELECT p.id FROM chat_messages m JOIN meal_plan_jobs j ON j.id=m.meal_job_id
            LEFT JOIN meal_plans p ON p.generation_job_id=j.id AND j.status='SUCCEEDED'
            WHERE m.conversation_id=? AND j.user_id=? AND m.meal_action='CREATED'
            ORDER BY m.turn_index DESC LIMIT 1
            """, UUID.class, conversation, owner);
        if (ids.isEmpty() || ids.getFirst() == null) return "Chưa có kết quả cho đề xuất gần nhất trong hội thoại này.";
        return plans.suggestionDays(owner, ids.getFirst()).stream().filter(day -> date.equals(day.date()))
            .map(day -> describe("Gợi ý gần nhất trong chat", day, slot)).findFirst()
            .orElse("Gợi ý gần nhất không có ngày " + date.format(DATE) + ".");
    }

    private static String describe(String label, MealPlans.PlanDay day, String slot) {
        if (slot != null) {
            var selected = day.meals().stream().filter(meal -> slot.equals(meal.slot())).findFirst();
            String header = label + " ngày " + day.date().format(DATE) + " — " + SLOTS.get(slot);
            if (selected.isEmpty()) return header + " chưa có món.";
            var kcal = selected.get().items().stream().map(MealPlans.Item::kcal).reduce(BigDecimal.ZERO, BigDecimal::add);
            return header + " (" + number(kcal) + " kcal)\n" + items(selected.get());
        }
        var reply = new StringBuilder(label + " ngày " + day.date().format(DATE) + " dự kiến "
            + number(day.totalKcal()) + " kcal.");
        if (day.targetKcal() != null) reply.append(" Mục tiêu lúc tạo ").append(number(day.targetKcal())).append(" kcal.");
        for (var meal : day.meals()) {
            reply.append("\n").append(SLOTS.get(meal.slot())).append(" — ").append(items(meal));
        }
        return reply.toString();
    }

    private static String items(MealPlans.Meal meal) {
        return meal.items().stream()
            .map(item -> item.recipeName() + " (" + number(item.servings()) + " phần, " + number(item.kcal()) + " kcal)")
            .collect(Collectors.joining(", "));
    }
}
