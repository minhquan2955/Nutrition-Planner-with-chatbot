package vn.nutrition.profile;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.time.*;
import java.util.List;

@RestController
@RequestMapping("/api/v1/me")
public class DashboardController {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final JdbcTemplate db;
    private final ObjectMapper json;

    private final ProfileService profiles;

    public DashboardController(JdbcTemplate db, ObjectMapper json, ProfileService profiles) {
        this.profiles = profiles;
        this.db = db;
        this.json = json;
    }

    public enum Metric {
        WEIGHT(500), WATER(99999), ENERGY(99999), SLEEP(24), STEPS(999999);
        final int max;
        Metric(int max) { this.max = max; }
    }
    public record Point(Metric metric, LocalDate date, BigDecimal amount) {}
    public record Diary(Metric selected, List<Point> points) {}

    @GetMapping("/metric-history")
    public Diary history(@AuthenticationPrincipal Account account) {
        String selected = db.queryForObject("SELECT tracked_metric FROM users WHERE id=?", String.class, account.id());
        var points = db.query("""
            SELECT metric, day, amount FROM metric_diary
            WHERE user_id=? AND day >= ? ORDER BY day
            """, (rs, n) -> new Point(Metric.valueOf(rs.getString("metric")), rs.getObject("day", LocalDate.class),
                rs.getBigDecimal("amount")), account.id(), LocalDate.now(ZONE).minusDays(27));
        return new Diary(Metric.valueOf(selected), points);
    }

    public record Preference(@NotNull Metric metric) {}
    @PutMapping("/tracked-metric")
    @ResponseStatus(org.springframework.http.HttpStatus.NO_CONTENT)
    public void select(@AuthenticationPrincipal Account account, @Valid @RequestBody Preference selection) {
        db.update("UPDATE users SET tracked_metric=? WHERE id=?", selection.metric().name(), account.id());
    }

    public record Entry(@NotNull Metric metric, @NotNull LocalDate date,
                        @NotNull @PositiveOrZero @Digits(integer=6, fraction=2) BigDecimal amount,
                        Integer profileVersion) {}
    @Transactional
    @PutMapping("/metric-history")
    public ProfileService.View recordEntry(@AuthenticationPrincipal Account account, @Valid @RequestBody Entry entry) {
        LocalDate today = LocalDate.now(ZONE);
        if (entry.date().isAfter(today) || entry.date().isBefore(today.minusDays(27)))
            throw ApiException.field("date", "Chọn ngày trong 28 ngày gần đây.");
        Metric metric = entry.metric();
        BigDecimal amount = entry.amount();
        if (amount.compareTo(BigDecimal.valueOf(metric.max)) > 0 ||
            (metric == Metric.WEIGHT && amount.signum() == 0) ||
            (metric == Metric.STEPS && amount.stripTrailingZeros().scale() > 0))
            throw ApiException.field("amount", "Giá trị ngoài phạm vi cho phép.");
        ProfileService.View updated = null;
        if (metric == Metric.WEIGHT && today.equals(entry.date())) {
            var view = profiles.get(account);
            var p = view.profile();
            if (entry.profileVersion() == null || view.version() != entry.profileVersion())
                throw new ApiException(409, "PROFILE_CONFLICT", "Hồ sơ đã thay đổi. Hãy tải lại trang.");
            if (amount.compareTo(p.weightKg()) != 0)
                updated = profiles.save(account, new ProfileInput(view.version(), p.birthDate(), p.sexForFormula(),
                    p.heightCm(), amount, p.activityLevel(), p.goal()));
        }
        db.update("""
            INSERT INTO metric_diary(user_id,metric,day,amount) VALUES (?,?,?,?)
            ON CONFLICT (user_id,metric,day) DO UPDATE SET amount=excluded.amount
            """, account.id(), metric.name(), entry.date(), amount);
        return updated == null ? profiles.get(account) : updated;
    }

    public record Task(@NotBlank @Size(max = 100) String label, boolean done) {}
    public record Update(@NotNull LocalDate date, @NotEmpty @Size(max = 20) List<@NotNull @Valid Task> items) {}
    public record Checklist(LocalDate date, List<Task> items, int streak) {}

    @GetMapping("/checklist")
    public Checklist checklist(@AuthenticationPrincipal Account account) throws JsonProcessingException {
        LocalDate today = LocalDate.now(ZONE);
        var rows = db.queryForList("SELECT items::text FROM daily_checklists WHERE user_id=? AND day=?",
            String.class, account.id(), today);
        List<Task> items = rows.isEmpty() ? List.of(new Task("Uống 1 ly nước sau khi thức dậy", false),
            new Task("Ăn rau trong một bữa", false), new Task("Chuẩn bị thực đơn ngày mai", false))
            : List.of(json.readValue(rows.getFirst(), Task[].class));
        int previous = db.queryForObject("""
            SELECT count(*) FROM (
                SELECT day, row_number() OVER (ORDER BY day DESC) AS sequence
                FROM daily_checklists WHERE user_id=? AND day < ? AND complete
            ) days WHERE day = ?::date - sequence::int
            """, Integer.class, account.id(), today, today);
        return new Checklist(today, items, previous + (items.stream().allMatch(Task::done) ? 1 : 0));
    }

    @Transactional
    @PutMapping("/checklist")
    public Checklist save(@AuthenticationPrincipal Account account, @Valid @RequestBody Update update)
            throws JsonProcessingException {
        if (!LocalDate.now(ZONE).equals(update.date()))
            throw ApiException.field("date", "Đã sang ngày mới. Hãy tải lại danh sách.");
        db.update("""
            INSERT INTO daily_checklists(user_id, day, items, complete) VALUES (?, ?, ?::jsonb, ?)
            ON CONFLICT (user_id, day) DO UPDATE SET items=excluded.items, complete=excluded.complete
            """, account.id(), update.date(), json.writeValueAsString(update.items()),
            update.items().stream().allMatch(Task::done));
        return checklist(account);
    }
}
