package vn.nutrition.profile;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me/checklist")
public class ChecklistController {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("HH:mm");
    private static final UUID DEFAULT_ID = new UUID(0, 1);
    private static final List<String> DEFAULT_TASKS = List.of("Uống 1 ly nước sau khi thức dậy",
        "Ăn rau trong một bữa", "Chuẩn bị thực đơn ngày mai");

    private final JdbcTemplate db;
    private final ObjectMapper json;

    public ChecklistController(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    record Task(String label, boolean done) {}
    record Template(@NotNull UUID id, @NotBlank @Size(max = 80) String name,
                    @NotEmpty @Size(max = 20) List<@NotBlank @Size(max = 100) String> tasks) {}
    record Settings(@NotNull @PositiveOrZero Integer version,
                    @NotNull @Size(max = 20) List<@NotNull @Valid Template> templates,
                    UUID activeId, @Pattern(regexp = "(?:[01][0-9]|2[0-3]):[0-5][0-9]") String reminderTime) {
        Template active() {
            return templates.stream().filter(template -> template.id().equals(activeId)).findFirst().orElse(null);
        }
    }
    record State(LocalDate date, List<Task> items, int streak, int revision, Settings settings) {}
    record Progress(@NotNull LocalDate date, @NotNull @PositiveOrZero Integer revision,
                    @NotNull @PositiveOrZero Integer index, @NotNull Boolean done) {}
    private record Preferences(Settings settings, int latestRevision, Map<UUID, Integer> templateRevisions) {
        int revision() {
            return settings.activeId() == null ? 0 : templateRevisions.get(settings.activeId());
        }
    }
    private record Stored(int version, int revision, String templates, String templateRevisions,
                          UUID activeId, LocalTime reminderTime) {}

    @GetMapping
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public State today(@AuthenticationPrincipal Account account) throws JsonProcessingException {
        LocalDate today = LocalDate.now(ZONE);
        return state(account.id(), today, preferences(account.id(), today));
    }

    @PutMapping
    @Transactional(rollbackFor = JsonProcessingException.class)
    public State recordProgress(@AuthenticationPrincipal Account account, @Valid @RequestBody Progress progress)
            throws JsonProcessingException {
        UUID user = account.id();
        lock(user);
        LocalDate today = LocalDate.now(ZONE);
        Preferences preferences = preferences(user, today);
        if (!today.equals(progress.date()) || preferences.settings().activeId() == null
            || preferences.revision() != progress.revision()) throw conflict();
        var items = new ArrayList<>(items(user, today, preferences));
        if (progress.index() >= items.size()) throw ApiException.field("index", "Không tìm thấy mục này trong checklist.");
        items.set(progress.index(), new Task(items.get(progress.index()).label(), progress.done()));
        db.update("""
            INSERT INTO daily_checklists(user_id, day, items, complete, revision) VALUES (?, ?, ?::jsonb, ?, ?)
            ON CONFLICT (user_id, revision, day) DO UPDATE
            SET items=excluded.items, complete=excluded.complete
            """, user, today, json.writeValueAsString(items), complete(items), preferences.revision());
        return state(user, today, preferences);
    }

    @PutMapping("/settings")
    @Transactional(rollbackFor = JsonProcessingException.class)
    public State saveSettings(@AuthenticationPrincipal Account account, @Valid @RequestBody Settings input)
            throws JsonProcessingException {
        UUID user = account.id();
        lock(user);
        LocalDate today = LocalDate.now(ZONE);
        Preferences previous = preferences(user, today);
        if (!previous.settings().version().equals(input.version())) throw conflict();
        if (input.templates().stream().map(Template::id).distinct().count() != input.templates().size())
            throw ApiException.field("templates", "Mỗi checklist phải có mã riêng.");
        if (input.activeId() != null && input.active() == null)
            throw ApiException.field("activeId", "Chọn một checklist đã lưu.");
        if (input.equals(previous.settings())) return state(user, today, previous);

        int latestRevision = previous.latestRevision();
        Map<UUID, Integer> revisions = new HashMap<>();
        for (Template template : input.templates()) {
            int revision = previous.settings().templates().contains(template)
                ? previous.templateRevisions().get(template.id()) : ++latestRevision;
            revisions.put(template.id(), revision);
        }
        var settings = new Settings(input.version() + 1, input.templates(), input.activeId(), input.reminderTime());
        db.update("""
            INSERT INTO checklist_preferences(user_id, version, revision, templates, template_revisions, active_id, reminder_time)
            VALUES (?, ?, ?, ?::jsonb, ?::jsonb, ?, ?)
            ON CONFLICT (user_id) DO UPDATE SET version=excluded.version, revision=excluded.revision,
                templates=excluded.templates, template_revisions=excluded.template_revisions,
                active_id=excluded.active_id, reminder_time=excluded.reminder_time
            """, user, settings.version(), latestRevision, json.writeValueAsString(settings.templates()),
            json.writeValueAsString(revisions), settings.activeId(),
            settings.reminderTime() == null ? null : LocalTime.parse(settings.reminderTime()));
        return state(user, today, new Preferences(settings, latestRevision, revisions));
    }

    private void lock(UUID user) {
        db.queryForObject("SELECT id FROM users WHERE id=? FOR NO KEY UPDATE", UUID.class, user);
    }

    private Preferences preferences(UUID user, LocalDate today) throws JsonProcessingException {
        var rows = db.query("""
            SELECT version, revision, templates::text, template_revisions::text, active_id, reminder_time
            FROM checklist_preferences WHERE user_id=?
            """, (rs, row) -> new Stored(rs.getInt("version"), rs.getInt("revision"), rs.getString("templates"),
                rs.getString("template_revisions"), rs.getObject("active_id", UUID.class),
                rs.getObject("reminder_time", LocalTime.class)), user);
        if (!rows.isEmpty()) {
            Stored stored = rows.getFirst();
            return new Preferences(new Settings(stored.version(), List.of(json.readValue(stored.templates(), Template[].class)),
                stored.activeId(), stored.reminderTime() == null ? null : CLOCK.format(stored.reminderTime())),
                stored.revision(), json.readValue(stored.templateRevisions(), new TypeReference<Map<UUID, Integer>>() {}));
        }
        var legacy = db.queryForList("""
            SELECT items::text FROM daily_checklists WHERE user_id=? AND revision=0 AND day<=? ORDER BY day DESC LIMIT 1
            """, String.class, user, today);
        var labels = legacy.isEmpty() ? DEFAULT_TASKS
            : List.of(json.readValue(legacy.getFirst(), Task[].class)).stream().map(Task::label).toList();
        var template = new Template(DEFAULT_ID, "Thói quen hằng ngày", labels);
        return new Preferences(new Settings(0, List.of(template), DEFAULT_ID, "20:00"), 0, Map.of(DEFAULT_ID, 0));
    }

    private List<Task> items(UUID user, LocalDate today, Preferences preferences) throws JsonProcessingException {
        Template active = preferences.settings().active();
        if (active == null) return List.of();
        var rows = db.queryForList("""
            SELECT items::text FROM daily_checklists WHERE user_id=? AND day=? AND revision=?
            """, String.class, user, today, preferences.revision());
        return rows.isEmpty() ? active.tasks().stream().map(label -> new Task(label, false)).toList()
            : List.of(json.readValue(rows.getFirst(), Task[].class));
    }

    private State state(UUID user, LocalDate today, Preferences preferences) throws JsonProcessingException {
        var items = items(user, today, preferences);
        int previous = items.isEmpty() ? 0 : db.queryForObject("""
            SELECT count(*) FROM (
                SELECT day, row_number() OVER (ORDER BY day DESC) AS sequence
                FROM daily_checklists WHERE user_id=? AND day < ? AND revision=? AND complete
            ) days WHERE day = ?::date - sequence::int
            """, Integer.class, user, today, preferences.revision(), today);
        return new State(today, items, previous + (complete(items) ? 1 : 0), preferences.revision(), preferences.settings());
    }

    private static boolean complete(List<Task> items) {
        return !items.isEmpty() && items.stream().allMatch(Task::done);
    }

    private static ApiException conflict() {
        return new ApiException(409, "CHECKLIST_CONFLICT", "Checklist đã thay đổi. Hãy tải lại và thử lại.");
    }
}
