package vn.nutrition.mealplan;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class MealPlans {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDate LAST_DATE = LocalDate.of(9999, 12, 31);
    private static final String PENDING = "status IN ('QUEUED', 'RUNNING')";
    private static final String EXPIRE = """
        UPDATE meal_plan_jobs SET status='TIMED_OUT', error_code='MEAL_PLAN_TIMEOUT', finished_at=clock_timestamp()
        WHERE deadline_at <= clock_timestamp() AND
        """ + PENDING;
    private static final String DAY_COLUMNS = """
        d.id AS day_id, d.date, d.target_kcal, m.meal_slot, i.recipe_id,
        i.recipe_name_snapshot, i.serving_multiplier, i.kcal
        """;
    private static final String DAY_ITEMS = """
        JOIN meals m ON m.plan_day_id=d.id JOIN meal_plan_items i ON i.meal_id=m.id
        """;

    record Context(UUID id, LocalDate date, int dayCount, BigDecimal targetKcal, String goal, String modelName) {}
    public enum ChatDecision { PENDING, ACCEPTED, REJECTED }
    public record Job(UUID jobId, String status, UUID mealPlanId, String errorCode, LocalDate startDate, int dayCount,
                      ChatDecision chatDecision) {}
    record PlanHeader(UUID id, String explanation) {}
    public record Item(UUID recipeId, String recipeName, BigDecimal servings, BigDecimal kcal) {}
    public record Meal(String slot, List<Item> items) {}
    public record PlanDay(LocalDate date, BigDecimal targetKcal, BigDecimal totalKcal, List<Meal> meals) {}
    record Plan(UUID id, LocalDate date, BigDecimal targetKcal, BigDecimal totalKcal, String explanation,
                List<Meal> meals, List<PlanDay> days) {}
    public record CalendarPlan(UUID id, PlanDay day, String explanation) {}
    public record CalendarDay(LocalDate date, CalendarPlan saved, CalendarPlan candidate) {}
    public record StartRequest(LocalDate startDate, int dayCount, BigDecimal requestedTargetKcal) {}
    public enum StartStatus { CREATED, ALREADY_ACTIVE, PROFILE_REQUIRED, METRICS_REQUIRED, MEAL_TARGET_MISMATCH, MEAL_AI_NOT_CONFIGURED }
    public record StartResult(StartStatus status, Job job) {}
    private record ProfileReference(UUID profileId, UUID calculationId, BigDecimal targetKcal) {}

    private final JdbcTemplate db;
    private final TransactionTemplate transaction;
    private final OpenAiMealPlanner planner;
    private final MealCatalog catalog;
    private final MealSuggestion validator;

    MealPlans(JdbcTemplate db, TransactionTemplate transaction, OpenAiMealPlanner planner,
              MealCatalog catalog, MealSuggestion validator) {
        this.db = db;
        this.transaction = transaction;
        this.planner = planner;
        this.catalog = catalog;
        this.validator = validator;
    }

    @Transactional
    public Job create(Account account, StartRequest request) {
        var result = start(account, request == null ? new StartRequest(LocalDate.now(ZONE), 1, null) : request, null);
        return switch (result.status()) {
            case CREATED, ALREADY_ACTIVE -> result.job();
            case PROFILE_REQUIRED -> throw new ApiException(409, "PROFILE_REQUIRED", "Hãy lưu hồ sơ dinh dưỡng trước khi tạo gợi ý.");
            case METRICS_REQUIRED -> throw new ApiException(409, "METRICS_REQUIRED", "Cần có kcal mục tiêu từ hồ sơ người trưởng thành để tạo gợi ý.");
            default -> throw new ApiException(503, "MEAL_AI_NOT_CONFIGURED", "Tính năng tạo gợi ý chưa được cấu hình trên máy chủ.");
        };
    }

    @Transactional
    public StartResult startFromChat(Account account, StartRequest request) {
        return start(account, request, request.dayCount() == 1 ? ChatDecision.PENDING : null);
    }

    private StartResult start(Account account, StartRequest request, ChatDecision decision) {
        validateRange(request.startDate(), request.dayCount());
        if (request.startDate().isBefore(LocalDate.now(ZONE))) {
            throw ApiException.field("startDate", "Chọn ngày bắt đầu hợp lệ cho thực đơn một hoặc bảy ngày.");
        }
        UUID userId = account.id();
        // The profile writer also locks this user row before changing the current version.
        db.queryForObject("SELECT id FROM users WHERE id=? FOR UPDATE", UUID.class, userId);
        expire(userId);
        Job pending = findJob(userId, null, true);
        if (pending != null) return new StartResult(StartStatus.ALREADY_ACTIVE, pending);
        var profile = currentProfile(userId);
        if (profile == null) return new StartResult(StartStatus.PROFILE_REQUIRED, null);
        if (profile.calculationId() == null) return new StartResult(StartStatus.METRICS_REQUIRED, null);
        if (request.requestedTargetKcal() != null && request.requestedTargetKcal().compareTo(profile.targetKcal()) != 0)
            return new StartResult(StartStatus.MEAL_TARGET_MISMATCH, null);
        String model = planner.modelName();
        if (model.isBlank())
            return new StartResult(StartStatus.MEAL_AI_NOT_CONFIGURED, null);

        UUID id = UUID.randomUUID();
        db.update("""
            INSERT INTO meal_plan_jobs (id, user_id, profile_id, calculation_id, start_date, day_count, status,
                                        deadline_at, model_name, prompt_version, chat_decision)
            VALUES (?, ?, ?, ?, ?, ?, 'QUEUED', clock_timestamp() + interval '180 seconds', ?, ?, ?)
            """, id, userId, profile.profileId(), profile.calculationId(), request.startDate(), request.dayCount(), model,
            request.dayCount() == 7 ? OpenAiMealPlanner.WEEK_PROMPT_VERSION : OpenAiMealPlanner.PROMPT_VERSION,
            decision == null ? null : decision.name());
        return new StartResult(StartStatus.CREATED, new Job(id, "QUEUED", null, null, request.startDate(), request.dayCount(), decision));
    }

    private ProfileReference currentProfile(UUID userId) {
        return db.query("""
            SELECT p.id AS profile_id, c.id AS calculation_id, c.target_kcal
            FROM nutrition_profiles p LEFT JOIN calculation_snapshots c ON c.profile_id=p.id
            WHERE p.user_id=? AND p.is_current
            """, (rs, row) -> new ProfileReference(rs.getObject("profile_id", UUID.class),
                rs.getObject("calculation_id", UUID.class), rs.getBigDecimal("target_kcal")), userId).stream().findFirst().orElse(null);
    }

    public Job job(UUID userId, UUID jobId) {
        expire(userId);
        return findJob(userId, jobId, false);
    }

    private Job findJob(UUID userId, UUID jobId, boolean pendingOnly) {
        String filter = pendingOnly ? " AND j.status IN ('QUEUED', 'RUNNING')" : jobId == null ? "" : " AND j.id=?";
        Object[] args = jobId == null ? new Object[]{userId} : new Object[]{userId, jobId};
        return db.query("""
            SELECT j.id, j.status, j.error_code, p.id AS plan_id, j.start_date, j.day_count, j.chat_decision FROM meal_plan_jobs j
            LEFT JOIN meal_plans p ON p.generation_job_id=j.id AND j.status='SUCCEEDED'
            WHERE j.user_id=?
            """ + filter + " ORDER BY j.requested_at DESC, j.id DESC LIMIT 1",
            (rs, row) -> new Job(rs.getObject("id", UUID.class), rs.getString("status"),
                rs.getObject("plan_id", UUID.class), rs.getString("error_code"),
                rs.getObject("start_date", LocalDate.class), rs.getInt("day_count"),
                rs.getString("chat_decision") == null ? null : ChatDecision.valueOf(rs.getString("chat_decision"))),
            args).stream().findFirst().orElse(null);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public ChatDecision decideChatMeal(UUID userId, UUID jobId, boolean accept, UUID expectedSavedId) {
        record Proposal(LocalDate date, UUID dayId, ChatDecision decision) {}
        var proposal = db.query("""
            SELECT d.date, d.id, j.chat_decision
            FROM meal_plan_jobs j JOIN meal_plans p ON p.generation_job_id=j.id
            JOIN meal_plan_days d ON d.meal_plan_id=p.id
            WHERE j.user_id=? AND j.id=? AND j.status='SUCCEEDED' AND j.chat_decision IS NOT NULL
            FOR UPDATE OF j
            """, (rs, row) -> new Proposal(rs.getObject("date", LocalDate.class), rs.getObject("id", UUID.class),
            ChatDecision.valueOf(rs.getString("chat_decision"))), userId, jobId).stream().findFirst()
            .orElseThrow(() -> new ApiException(404, "CHAT_MEAL_NOT_FOUND", "Không tìm thấy đề xuất thực đơn."));
        ChatDecision decision = accept ? ChatDecision.ACCEPTED : ChatDecision.REJECTED;
        if (proposal.decision() == decision) return decision;
        if (proposal.decision() != ChatDecision.PENDING) {
            throw new ApiException(409, "CHAT_MEAL_ALREADY_DECIDED", "Đề xuất này đã được xử lý.");
        }
        if (accept) saveCalendarDay(userId, proposal.date(), proposal.dayId(), expectedSavedId, null);
        db.update("UPDATE meal_plan_jobs SET chat_decision=? WHERE id=?", decision.name(), jobId);
        return decision;
    }

    private static void validateRange(LocalDate startDate, int dayCount) {
        if (dayCount != 1 && dayCount != 7) {
            throw ApiException.field("dayCount", "Chọn lịch một hoặc bảy ngày.");
        }
        if (startDate == null || startDate.getYear() < 1 || startDate.isAfter(LAST_DATE.minusDays(dayCount - 1))) {
            throw ApiException.field("startDate", "Chọn ngày bắt đầu hợp lệ.");
        }
    }

    public List<PlanDay> suggestionDays(UUID owner, UUID planId) {
        var suggestion = plan(owner, java.util.Objects.requireNonNull(planId));
        return suggestion == null ? List.of() : suggestion.days();
    }

    public List<CalendarDay> calendar(UUID userId, LocalDate startDate, int dayCount) {
        validateRange(startDate, dayCount);
        return db.query("SELECT " + DAY_COLUMNS + """
            , p.explanation, x.candidate
            FROM meal_plan_calendar c
            CROSS JOIN LATERAL (VALUES (c.saved_day_id, false), (c.candidate_day_id, true)) x(day_id, candidate)
            JOIN meal_plan_days d ON d.id=x.day_id JOIN meal_plans p ON p.id=d.meal_plan_id
            """ + DAY_ITEMS + """
            WHERE c.user_id=? AND c.date>=? AND c.date<?
            ORDER BY c.date, x.candidate, m.sequence_number, i.sequence_number
            """, rs -> {
                var saved = new LinkedHashMap<LocalDate, CalendarPlan>();
                var candidates = new LinkedHashMap<LocalDate, CalendarPlan>();
                while (rs.next()) {
                    var plans = rs.getBoolean("candidate") ? candidates : saved;
                    var date = rs.getObject("date", LocalDate.class);
                    CalendarPlan version = plans.get(date);
                    if (version == null) {
                        version = new CalendarPlan(rs.getObject("day_id", UUID.class), readDay(rs), rs.getString("explanation"));
                        plans.put(date, version);
                    }
                    addItem(version.day(), rs);
                }
                return saved.entrySet().stream().map(entry -> new CalendarDay(entry.getKey(),
                    completeCalendarPlan(entry.getValue()), completeCalendarPlan(candidates.get(entry.getKey())))).toList();
            }, userId, startDate, startDate.plusDays(dayCount));
    }

    public void resolve(UUID userId, LocalDate date, UUID candidateId, boolean overwrite, UUID expectedSavedId) {
        validateRange(date, 1);
        if (db.update("""
            UPDATE meal_plan_calendar
            SET saved_day_id=CASE WHEN ? THEN candidate_day_id ELSE saved_day_id END, candidate_day_id=NULL
            WHERE user_id=? AND date=? AND candidate_day_id=? AND saved_day_id=COALESCE(?, saved_day_id)
            """, overwrite, userId, date, candidateId, expectedSavedId) == 0) {
            throw new ApiException(409, "MEAL_PLAN_REVIEW_CHANGED", "Gợi ý cho ngày này đã thay đổi. Vui lòng xem lại lịch.");
        }
    }

    @Transactional
    CalendarDay saveManual(UUID userId, LocalDate date, UUID expectedSavedId, List<MealSuggestion.ManualMeal> meals, UUID resolveCandidateId) {
        validateRange(date, 1);
        var recipes = catalog.recipes();
        var byId = recipes.stream().collect(Collectors.toMap(MealCatalog.Recipe::id, Function.identity()));
        var kcalById = recipes.stream().collect(Collectors.toMap(MealCatalog.Recipe::id, MealCatalog.Recipe::kcalPerServing));
        MealSuggestion.Plan plan;
        try {
            plan = validator.validateManual(meals, kcalById);
        } catch (IllegalArgumentException e) {
            throw ApiException.field("meals", "Chọn món có trong danh mục và nhập từ 0,25 đến 3 khẩu phần, tối đa 4 món khác nhau mỗi bữa.");
        }
        var profile = currentProfile(userId);
        UUID planId = UUID.randomUUID();
        db.update("INSERT INTO meal_plans (id, manual_user_id, explanation) VALUES (?, ?, ?)",
            planId, userId, plan.explanation());
        UUID dayId = saveDay(planId, date, profile == null ? null : profile.targetKcal(), plan, byId);
        saveCalendarDay(userId, date, dayId, expectedSavedId, resolveCandidateId);
        return calendar(userId, date, 1).getFirst();
    }

    private void saveCalendarDay(UUID userId, LocalDate date, UUID dayId, UUID expectedSavedId, UUID resolveCandidateId) {
        int changed;
        if (expectedSavedId == null) {
            changed = db.update("""
                INSERT INTO meal_plan_calendar (user_id, date, saved_day_id) VALUES (?, ?, ?)
                ON CONFLICT (user_id, date) DO NOTHING
                """, userId, date, dayId);
        } else if (resolveCandidateId != null) {
            changed = db.update("""
                UPDATE meal_plan_calendar
                SET saved_day_id=?, candidate_day_id=CASE WHEN candidate_day_id=? THEN NULL ELSE candidate_day_id END
                WHERE user_id=? AND date=? AND saved_day_id=?
                """, dayId, resolveCandidateId, userId, date, expectedSavedId);
        } else {
            changed = db.update("""
                UPDATE meal_plan_calendar SET saved_day_id=? WHERE user_id=? AND date=? AND saved_day_id=?
                """, dayId, userId, date, expectedSavedId);
        }
        if (changed == 0) {
            throw new ApiException(409, "MEAL_PLAN_EDIT_CONFLICT", "Thực đơn đã thay đổi ở phiên khác. Hãy tải lại ngày này trước khi lưu.");
        }
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public Plan latestSaved(UUID userId) {
        return plan(userId, null, true);
    }

    Plan plan(UUID userId, UUID planId) {
        return plan(userId, planId, false);
    }

    private Plan plan(UUID userId, UUID planId, boolean onlySaved) {
        String filter = planId == null ? "" : " AND p.id=?";
        if (onlySaved) filter += """
            AND EXISTS (SELECT 1 FROM meal_plan_calendar c JOIN meal_plan_days d ON d.id=c.saved_day_id
                        WHERE c.user_id=COALESCE(p.manual_user_id, j.user_id) AND d.meal_plan_id=p.id)
            """;
        Object[] args = planId == null ? new Object[]{userId} : new Object[]{userId, planId};
        PlanHeader header = db.query("""
            SELECT p.id, p.explanation
            FROM meal_plans p LEFT JOIN meal_plan_jobs j ON j.id=p.generation_job_id AND j.status='SUCCEEDED'
            WHERE COALESCE(p.manual_user_id, j.user_id)=?
            """ + filter + " ORDER BY p.created_at DESC, p.id DESC LIMIT 1",
            (rs, row) -> new PlanHeader(rs.getObject("id", UUID.class), rs.getString("explanation")),
            args).stream().findFirst().orElse(null);
        if (header == null) return null;
        String savedDays = onlySaved ? " AND EXISTS (SELECT 1 FROM meal_plan_calendar c WHERE c.saved_day_id=d.id)" : "";
        return db.query("SELECT " + DAY_COLUMNS + " FROM meal_plan_days d " + DAY_ITEMS
            + " WHERE d.meal_plan_id=? " + savedDays + """
            ORDER BY d.date, m.sequence_number, i.sequence_number
            """, rs -> {
                var days = new LinkedHashMap<LocalDate, PlanDay>();
                while (rs.next()) {
                    LocalDate date = rs.getObject("date", LocalDate.class);
                    if (!days.containsKey(date)) days.put(date, readDay(rs));
                    addItem(days.get(date), rs);
                }
                var complete = days.values().stream().map(MealPlans::completeDay).toList();
                if (complete.isEmpty()) return null;
                var first = complete.getFirst();
                boolean single = complete.size() == 1;
                return new Plan(header.id(), first.date(), first.targetKcal(), single ? first.totalKcal() : null,
                    header.explanation(), single ? first.meals() : List.of(), complete);
            }, header.id());
    }

    private static PlanDay readDay(ResultSet rs) throws SQLException {
        return new PlanDay(rs.getObject("date", LocalDate.class), rs.getBigDecimal("target_kcal"), null, new ArrayList<>());
    }

    private static void addItem(PlanDay day, ResultSet rs) throws SQLException {
        var meals = day.meals();
        String slot = rs.getString("meal_slot");
        if (meals.isEmpty() || !meals.getLast().slot().equals(slot)) meals.add(new Meal(slot, new ArrayList<>()));
        meals.getLast().items().add(new Item(rs.getObject("recipe_id", UUID.class), rs.getString("recipe_name_snapshot"),
            rs.getBigDecimal("serving_multiplier"), rs.getBigDecimal("kcal")));
    }

    private static PlanDay completeDay(PlanDay day) {
        var total = day.meals().stream().flatMap(meal -> meal.items().stream()).map(Item::kcal).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new PlanDay(day.date(), day.targetKcal(), total, day.meals());
    }

    private static CalendarPlan completeCalendarPlan(CalendarPlan version) {
        return version == null ? null : new CalendarPlan(version.id(), completeDay(version.day()), version.explanation());
    }

    void expire(UUID userId) {
        if (userId == null) db.update(EXPIRE);
        else db.update(EXPIRE + " AND user_id=?", userId);
    }

    Context claim() {
        return db.query("""
            WITH claimed AS (
                UPDATE meal_plan_jobs SET status='RUNNING', catalog_version=?
                WHERE id=(
                    SELECT id FROM meal_plan_jobs
                    WHERE status='QUEUED' AND deadline_at>clock_timestamp()
                    ORDER BY requested_at, id LIMIT 1 FOR UPDATE SKIP LOCKED
                )
                RETURNING id, start_date, day_count, calculation_id, profile_id, model_name
            )
            SELECT j.id, j.start_date, j.day_count, j.model_name, c.target_kcal, p.goal FROM claimed j
            JOIN calculation_snapshots c ON c.id=j.calculation_id JOIN nutrition_profiles p ON p.id=j.profile_id
            """, (rs, row) -> new Context(rs.getObject("id", UUID.class), rs.getObject("start_date", LocalDate.class),
                rs.getInt("day_count"), rs.getBigDecimal("target_kcal"), rs.getString("goal"), rs.getString("model_name")),
            MealCatalog.VERSION).stream().findFirst().orElse(null);
    }

    Long startAttempt(UUID id) {
        return db.query("""
            UPDATE meal_plan_jobs SET attempt_count=attempt_count+1
            WHERE id=? AND status='RUNNING' AND attempt_count<3 AND deadline_at>clock_timestamp()
            RETURNING floor(extract(epoch FROM (deadline_at-clock_timestamp()))*1000)::bigint
            """, (rs, row) -> rs.getLong(1), id).stream().findFirst().orElse(null);
    }

    void recordUsage(UUID id, OpenAiMealPlanner.Answer answer) {
        db.update("UPDATE meal_plan_jobs SET input_tokens=input_tokens+?, output_tokens=output_tokens+? WHERE id=?",
            answer.inputTokens(), answer.outputTokens(), id);
    }

    void fail(UUID id, String code) {
        db.update("""
            UPDATE meal_plan_jobs SET status=CASE WHEN deadline_at<=statement_timestamp() THEN 'TIMED_OUT' ELSE 'FAILED' END,
                error_code=CASE WHEN deadline_at<=statement_timestamp() THEN 'MEAL_PLAN_TIMEOUT' ELSE ? END,
                finished_at=clock_timestamp()
            WHERE id=? AND status='RUNNING'
            """, code, id);
    }

    void save(Context ctx, MealSuggestion.Week suggestion, Map<UUID, MealCatalog.Recipe> recipes) {
        if (suggestion.days().size() != ctx.dayCount()) throw new IllegalArgumentException("Wrong meal plan duration");
        transaction.executeWithoutResult(tx -> {
            var running = db.query("""
                SELECT id FROM meal_plan_jobs WHERE id=? AND status='RUNNING' AND deadline_at>clock_timestamp() FOR UPDATE
                """, (rs, row) -> rs.getObject("id", UUID.class), ctx.id());
            if (running.isEmpty()) return;
            UUID planId = UUID.randomUUID();
            db.update("INSERT INTO meal_plans (id, generation_job_id, explanation) VALUES (?, ?, ?)",
                planId, ctx.id(), suggestion.explanation());
            for (int index = 0; index < ctx.dayCount(); index++) {
                saveDay(planId, ctx.date().plusDays(index), ctx.targetKcal(), suggestion.days().get(index), recipes);
            }
            db.update("""
                INSERT INTO meal_plan_calendar (user_id, date, saved_day_id)
                SELECT j.user_id, d.date, d.id FROM meal_plan_days d
                JOIN meal_plans p ON p.id=d.meal_plan_id JOIN meal_plan_jobs j ON j.id=p.generation_job_id
                WHERE p.id=? AND j.chat_decision IS NULL ORDER BY d.date
                ON CONFLICT (user_id, date) DO UPDATE SET candidate_day_id=EXCLUDED.saved_day_id
                """, planId);
            if (db.update("""
                UPDATE meal_plan_jobs SET status='SUCCEEDED', finished_at=clock_timestamp()
                WHERE id=? AND deadline_at>clock_timestamp()
                """, ctx.id()) == 0) tx.setRollbackOnly();
        });
        // A response that crossed the deadline could not commit a plan.
        expire(null);
    }

    private UUID saveDay(UUID planId, LocalDate date, BigDecimal target, MealSuggestion.Plan day,
                         Map<UUID, MealCatalog.Recipe> recipes) {
        UUID dayId = UUID.randomUUID();
        db.update("INSERT INTO meal_plan_days (id, meal_plan_id, date, target_kcal) VALUES (?, ?, ?, ?)",
            dayId, planId, date, target);
        for (var meal : day.meals()) {
            UUID mealId = UUID.randomUUID();
            db.update("INSERT INTO meals (id, plan_day_id, meal_slot, sequence_number) VALUES (?, ?, ?, ?)",
                mealId, dayId, meal.slot().name(), meal.slot().ordinal() + 1);
            int order = 0;
            for (var item : meal.items()) {
                var recipe = recipes.get(item.recipeId());
                db.update("""
                    INSERT INTO meal_plan_items (meal_id, recipe_id, sequence_number, serving_multiplier,
                                                 recipe_name_snapshot, ingredient_snapshot_json, kcal)
                    VALUES (?, ?, ?, ?, ?, ?::jsonb, ?)
                    """, mealId, recipe.id(), ++order, item.servings(), recipe.name(), recipe.ingredients().toString(), item.kcal());
            }
        }
        return dayId;
    }
}
