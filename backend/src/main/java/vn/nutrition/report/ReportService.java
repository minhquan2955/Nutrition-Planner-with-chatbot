package vn.nutrition.report;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
public class ReportService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final BigDecimal LOWER_FACTOR = new BigDecimal("0.90");
    private static final BigDecimal UPPER_FACTOR = new BigDecimal("1.10");

    public record Target(BigDecimal kcal, BigDecimal proteinG, BigDecimal carbohydrateG, BigDecimal fatG, BigDecimal waterMl) {}

    public record MacroShare(BigDecimal proteinPct, BigDecimal carbohydratePct, BigDecimal fatPct) {}

    public record DayPoint(
        LocalDate date,
        int entryCount,
        BigDecimal kcal,
        BigDecimal proteinG,
        BigDecimal carbohydrateG,
        BigDecimal fatG,
        String status
    ) {}

    public record MetricPoint(LocalDate date, BigDecimal amount) {}

    public record NutritionReport(
        String range,
        LocalDate startDate,
        LocalDate endDate,
        int days,
        int loggedDays,
        Target target,
        BigDecimal totalKcal,
        BigDecimal avgKcal,
        BigDecimal avgProteinG,
        BigDecimal avgCarbG,
        BigDecimal avgFatG,
        MacroShare macroShare,
        int onTargetDays,
        int underTargetDays,
        int overTargetDays,
        BigDecimal complianceRatePct,
        List<DayPoint> series,
        List<MetricPoint> weightTrend,
        BigDecimal weightStart,
        BigDecimal weightEnd,
        BigDecimal weightDelta,
        int waterLoggedDays,
        BigDecimal avgWaterMl
    ) {}

    private record RawDay(int count, BigDecimal kcal, BigDecimal protein, BigDecimal carb, BigDecimal fat) {}

    private final JdbcTemplate db;

    public ReportService(JdbcTemplate db) {
        this.db = db;
    }

    public NutritionReport nutrition(Account account, String rangeParam, LocalDate endDateParam) {
        String range = rangeParam == null || rangeParam.isBlank() ? "week" : rangeParam.trim().toLowerCase(Locale.ROOT);
        int days = switch (range) {
            case "day" -> 1;
            case "week" -> 7;
            case "month" -> 30;
            default -> throw ApiException.field("range", "Phạm vi báo cáo phải là day, week hoặc month.");
        };
        LocalDate endDate = endDateParam != null ? endDateParam : LocalDate.now(ZONE);
        LocalDate startDate = endDate.minusDays(days - 1L);

        Target target = db.query("""
            SELECT c.target_kcal, c.protein_g, c.carbohydrate_g, c.fat_g, c.water_ml
            FROM nutrition_profiles p
            JOIN calculation_snapshots c ON c.profile_id = p.id
            WHERE p.user_id = ? AND p.is_current
            LIMIT 1
            """, (rs, n) -> new Target(
            scale2(rs.getBigDecimal("target_kcal")),
            scale2(rs.getBigDecimal("protein_g")),
            scale2(rs.getBigDecimal("carbohydrate_g")),
            scale2(rs.getBigDecimal("fat_g")),
            scale2(rs.getBigDecimal("water_ml"))
        ), account.id()).stream().findFirst().orElse(null);

        Map<LocalDate, RawDay> rawByDate = new LinkedHashMap<>();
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
            rawByDate.put(rs.getObject("entry_date", LocalDate.class), new RawDay(
                rs.getInt("entry_count"),
                scale2(rs.getBigDecimal("kcal")),
                scale2(rs.getBigDecimal("protein_g")),
                scale2(rs.getBigDecimal("carbohydrate_g")),
                scale2(rs.getBigDecimal("fat_g"))
            ));
        }, account.id(), startDate, endDate);

        BigDecimal lower = target != null ? target.kcal().multiply(LOWER_FACTOR) : null;
        BigDecimal upper = target != null ? target.kcal().multiply(UPPER_FACTOR) : null;

        List<DayPoint> series = new ArrayList<>(days);
        int loggedDays = 0;
        int onTarget = 0;
        int underTarget = 0;
        int overTarget = 0;
        BigDecimal sumKcal = BigDecimal.ZERO;
        BigDecimal sumProtein = BigDecimal.ZERO;
        BigDecimal sumCarb = BigDecimal.ZERO;
        BigDecimal sumFat = BigDecimal.ZERO;

        for (int i = 0; i < days; i++) {
            LocalDate d = startDate.plusDays(i);
            RawDay raw = rawByDate.get(d);
            if (raw == null || raw.count() == 0) {
                series.add(new DayPoint(d, 0, zero2(), zero2(), zero2(), zero2(), "EMPTY"));
                continue;
            }
            loggedDays++;
            sumKcal = sumKcal.add(raw.kcal());
            sumProtein = sumProtein.add(raw.protein());
            sumCarb = sumCarb.add(raw.carb());
            sumFat = sumFat.add(raw.fat());

            String status;
            if (target == null) {
                status = "NO_TARGET";
            } else if (raw.kcal().compareTo(lower) < 0) {
                status = "UNDER";
                underTarget++;
            } else if (raw.kcal().compareTo(upper) > 0) {
                status = "OVER";
                overTarget++;
            } else {
                status = "ON_TARGET";
                onTarget++;
            }
            series.add(new DayPoint(d, raw.count(), raw.kcal(), raw.protein(), raw.carb(), raw.fat(), status));
        }

        BigDecimal divisor = loggedDays > 0 ? BigDecimal.valueOf(loggedDays) : BigDecimal.ONE;
        BigDecimal avgKcal = loggedDays > 0 ? sumKcal.divide(divisor, 2, RoundingMode.HALF_UP) : zero2();
        BigDecimal avgProtein = loggedDays > 0 ? sumProtein.divide(divisor, 2, RoundingMode.HALF_UP) : zero2();
        BigDecimal avgCarb = loggedDays > 0 ? sumCarb.divide(divisor, 2, RoundingMode.HALF_UP) : zero2();
        BigDecimal avgFat = loggedDays > 0 ? sumFat.divide(divisor, 2, RoundingMode.HALF_UP) : zero2();

        MacroShare macroShare = computeMacroShare(sumProtein, sumCarb, sumFat);
        BigDecimal complianceRate = (target != null && loggedDays > 0)
            ? BigDecimal.valueOf(onTarget * 100L).divide(BigDecimal.valueOf(loggedDays), 1, RoundingMode.HALF_UP)
            : null;

        List<MetricPoint> weightTrend = db.query("""
            SELECT day, amount FROM metric_diary
            WHERE user_id = ? AND metric = 'WEIGHT' AND day BETWEEN ? AND ?
            ORDER BY day
            """, (rs, n) -> new MetricPoint(rs.getObject("day", LocalDate.class), scale2(rs.getBigDecimal("amount"))),
            account.id(), startDate, endDate);
        BigDecimal weightStart = weightTrend.isEmpty() ? null : weightTrend.getFirst().amount();
        BigDecimal weightEnd = weightTrend.isEmpty() ? null : weightTrend.getLast().amount();
        BigDecimal weightDelta = weightTrend.size() >= 2 ? scale2(weightEnd.subtract(weightStart)) : null;

        List<BigDecimal> waterValues = db.query("""
            SELECT amount FROM metric_diary
            WHERE user_id = ? AND metric = 'WATER' AND day BETWEEN ? AND ?
            """, (rs, n) -> rs.getBigDecimal("amount"), account.id(), startDate, endDate);
        int waterDays = waterValues.size();
        BigDecimal avgWater = waterDays > 0
            ? waterValues.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
                .divide(BigDecimal.valueOf(waterDays), 0, RoundingMode.HALF_UP)
            : zero2();

        return new NutritionReport(
            range, startDate, endDate, days, loggedDays, target,
            scale2(sumKcal), avgKcal, avgProtein, avgCarb, avgFat,
            macroShare, onTarget, underTarget, overTarget, complianceRate,
            series, weightTrend, weightStart, weightEnd, weightDelta, waterDays, avgWater
        );
    }

    private static MacroShare computeMacroShare(BigDecimal proteinG, BigDecimal carbG, BigDecimal fatG) {
        BigDecimal pKcal = proteinG.multiply(BigDecimal.valueOf(4));
        BigDecimal cKcal = carbG.multiply(BigDecimal.valueOf(4));
        BigDecimal fKcal = fatG.multiply(BigDecimal.valueOf(9));
        BigDecimal total = pKcal.add(cKcal).add(fKcal);
        if (total.signum() <= 0) {
            return new MacroShare(zero1(), zero1(), zero1());
        }
        BigDecimal pPct = pKcal.multiply(BigDecimal.valueOf(100)).divide(total, 1, RoundingMode.HALF_UP);
        BigDecimal cPct = cKcal.multiply(BigDecimal.valueOf(100)).divide(total, 1, RoundingMode.HALF_UP);
        BigDecimal fPct = BigDecimal.valueOf(100).subtract(pPct).subtract(cPct).max(BigDecimal.ZERO).setScale(1, RoundingMode.HALF_UP);
        return new MacroShare(pPct, cPct, fPct);
    }

    private static BigDecimal scale2(BigDecimal v) {
        return (v == null ? BigDecimal.ZERO : v).setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal zero2() {
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    private static BigDecimal zero1() {
        return BigDecimal.ZERO.setScale(1, RoundingMode.HALF_UP);
    }
}
