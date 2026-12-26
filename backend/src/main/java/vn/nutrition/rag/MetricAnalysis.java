package vn.nutrition.rag;

import org.springframework.jdbc.core.JdbcTemplate;
import vn.nutrition.profile.ProfileService;
import vn.nutrition.rag.PersonalChat.Lookup;
import vn.nutrition.rag.PersonalChat.Topic;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.EnumMap;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.nutrition.rag.PersonalChat.number;

final class MetricAnalysis {
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu");
    private static final Pattern PERIOD = Pattern.compile(
        "\\b(?:(\\d{1,2}) ngay(?: gan day| vua qua| qua| nay)?|tuan nay|tuan truoc|tuan qua|gan day|hom nay|hom qua|hom kia)\\b");
    private static final Pattern SUBJECT = Pattern.compile(
        "(?:(phan tich|danh gia|so sanh|xu huong|thong ke|trung binh|xem|con) )?"
        + "(?:cac |nhung )?(can nang|luong nuoc uong|luong nuoc|nuoc|giac ngu|so gio ngu|so buoc(?: chan)?|buoc chan|"
        + "nang luong(?: nhap tay)?|chi so(?: suc khoe| co the)?|nhat ky suc khoe)"
        + "(?: (?:cua |ma )?(?:toi|minh|em))?(?: (?:da ghi|da nhap|thay doi the nao|thi sao|ra sao|the nao|la bao nhieu))?");

    static Lookup recognize(String key, String previous, LocalDate today) {
        String[] context = previous.split(":");
        Topic prior = context.length > 1 ? Topic.valueOf(context[0]) : null;
        boolean follow = prior != null && prior.diary();
        var period = PERIOD.matcher(key);
        boolean dated = period.find();
        LocalDate start = today;
        int days = 1;
        if (dated) {
            if (period.group(1) != null) {
                days = Integer.parseInt(period.group(1));
                if (days < 1 || days > 28) return null;
                start = today.minusDays(days - 1);
            } else {
                switch (period.group()) {
                    case "tuan nay" -> { days = today.getDayOfWeek().getValue(); start = today.minusDays(days - 1); }
                    case "tuan truoc" -> { days = 7; start = today.minusDays(today.getDayOfWeek().getValue() + 6); }
                    case "tuan qua", "gan day" -> { days = 7; start = today.minusDays(6); }
                    case "hom qua" -> start = today.minusDays(1);
                    case "hom kia" -> start = today.minusDays(2);
                }
            }
            if (period.find()) return null;
            key = period.replaceFirst("").strip().replaceAll(" +", " ");
            if (follow && key.matches("|con|thi sao|phan tich|con thi sao")) return new Lookup(prior, start, days);
        }
        if (follow && key.matches("phan tich(?: giup minh)?|xu huong thi sao|phan tich ky hon")) {
            var date = LocalDate.parse(context[1]);
            return context.length == 3 ? new Lookup(prior, date, Integer.parseInt(context[2]))
                : new Lookup(prior, date.minusDays(6), 7);
        }
        if (dated) key = key.replaceFirst(" (?:trong|trong vong)$", "");
        var subject = SUBJECT.matcher(key);
        if (!subject.matches()) return null;
        Topic topic = switch (subject.group(2)) {
            case "can nang" -> Topic.WEIGHT;
            case "nuoc", "luong nuoc", "luong nuoc uong" -> Topic.WATER;
            case "giac ngu", "so gio ngu" -> Topic.SLEEP;
            case "so buoc", "so buoc chan", "buoc chan" -> Topic.STEPS;
            case "nang luong", "nang luong nhap tay" -> Topic.ENERGY;
            default -> Topic.METRICS;
        };
        if (dated) return new Lookup(topic, start, days);
        if (follow && "con".equals(subject.group(1)))
            return new Lookup(topic, LocalDate.parse(context[1]), context.length == 3 ? Integer.parseInt(context[2]) : 1);
        if ((subject.group(1) != null && subject.group(1).matches("phan tich|danh gia|so sanh|xu huong|thong ke|trung binh"))
            || key.endsWith("thay doi the nao")) return new Lookup(topic, today.minusDays(6), 7);
        return null;
    }

    record Point(Topic topic, LocalDate date, BigDecimal amount) {}

    static String answer(JdbcTemplate db, UUID owner, Lookup lookup, Supplier<ProfileService.View> profile) {
        var start = lookup.date();
        var end = start.plusDays(lookup.days() - 1);
        boolean single = lookup.days() == 1;
        var points = db.query("""
            SELECT metric, day, amount FROM metric_diary
            WHERE user_id=? AND day BETWEEN ? AND ? AND (?='METRICS' OR metric=?)
            AND metric IN ('WATER','WEIGHT','SLEEP','STEPS','ENERGY') ORDER BY day
            """, (rs, row) -> new Point(Topic.valueOf(rs.getString(1)), rs.getObject(2, LocalDate.class),
                rs.getBigDecimal(3)), owner, single ? start.minusDays(27) : start, end,
            lookup.topic().name(), lookup.topic().name());
        var grouped = points.stream().collect(Collectors.groupingBy(Point::topic,
            () -> new EnumMap<>(Topic.class), Collectors.toList()));
        if (single) grouped.values().removeIf(list -> !list.getLast().date().equals(start));
        String period = single ? "ngày " + start.format(DATE) : "từ " + start.format(DATE) + " đến " + end.format(DATE);
        if (grouped.isEmpty()) return "Bạn chưa ghi " + label(lookup.topic()).toLowerCase(java.util.Locale.ROOT)
            + " " + period + ".";
        var view = grouped.containsKey(Topic.WATER) || grouped.containsKey(Topic.WEIGHT) ? profile.get() : null;
        var reply = new StringBuilder("Nhật ký " + period);
        grouped.forEach((topic, rows) -> {
            BigDecimal target = null;
            if (view != null && view.metrics() != null) {
                if (topic == Topic.WATER) target = view.metrics().waterMl();
                if (topic == Topic.WEIGHT) target = view.profile().targetWeightKg();
            }
            reply.append("\n\n").append(summarize(rows, lookup.days(), target));
        });
        return reply.toString();
    }

    private static String label(Topic topic) {
        return switch (topic) {
            case WATER -> "Lượng nước uống";
            case WEIGHT -> "Cân nặng";
            case SLEEP -> "Giấc ngủ";
            case STEPS -> "Số bước chân";
            case ENERGY -> "Năng lượng nhập thủ công";
            default -> "Chỉ số sức khỏe";
        };
    }

    static String summarize(List<Point> rows, int days, BigDecimal target) {
        var last = rows.getLast();
        var topic = last.topic();
        String unit = switch (topic) {
            case WEIGHT -> " kg";
            case WATER -> " ml";
            case SLEEP -> " giờ";
            case STEPS -> " bước";
            case ENERGY -> " kcal";
            default -> throw new IllegalArgumentException("Unknown metric");
        };
        int count = rows.size();
        var out = new StringBuilder(label(topic)).append(" — ");
        if (days > 1) {
            var values = rows.stream().map(Point::amount).toList();
            var mean = values.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(count), 2, RoundingMode.HALF_UP);
            out.append("đã ghi ").append(count).append("/").append(days).append(" ngày. ");
            if (count > 1) {
                out.append("Trung bình các ngày đã ghi ").append(number(mean)).append(unit)
                    .append(", thấp nhất ").append(number(java.util.Collections.min(values))).append(unit)
                    .append(", cao nhất ").append(number(java.util.Collections.max(values))).append(unit).append(". ");
            }
            out.append("Gần nhất ngày ").append(last.date().format(DATE)).append(" ghi ");
        }
        out.append(number(last.amount())).append(unit).append(".");
        if (count > 1) {
            var first = days == 1 ? rows.get(count - 2) : rows.getFirst();
            var delta = last.amount().subtract(first.amount());
            out.append(delta.signum() == 0 ? " Không đổi" :
                (delta.signum() > 0 ? " Tăng " : " Giảm ") + number(delta.abs()) + unit)
                .append(" so với ").append(number(first.amount())).append(unit)
                .append(" ngày ").append(first.date().format(DATE)).append(".");
        } else {
            out.append(" Chưa đủ hai lần ghi để so sánh.");
        }
        if (target != null) {
            var gap = last.amount().subtract(target);
            out.append(" Lần ghi gần nhất ").append(gap.signum() == 0 ? "bằng" :
                (gap.signum() > 0 ? "cao hơn " : "thấp hơn ") + number(gap.abs()) + unit + " so với")
                .append(topic == Topic.WATER ? " mốc nước ước tính hiện tại " : " cân nặng mục tiêu hiện tại ")
                .append(number(target)).append(unit).append(".");
            if (topic == Topic.WEIGHT && count > 1) {
                var earlier = days == 1 ? rows.get(count - 2) : rows.getFirst();
                var progress = earlier.amount().subtract(target).abs().subtract(gap.abs());
                if (progress.signum() != 0) out.append(" Khoảng cách tới mục tiêu đã ")
                    .append(progress.signum() > 0 ? "thu hẹp " : "tăng thêm ")
                    .append(number(progress.abs())).append(unit).append(".");
            }
        }
        return out.toString();
    }
}
