package vn.nutrition.rag;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import vn.nutrition.common.ApiException;
import vn.nutrition.mealplan.MealPlans;

import java.text.Normalizer;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

@Component
class ChatMealChanges {
    private static final Pattern APPLY = Pattern.compile(
        "^(?:hay |toi muon |cho minh )?(?:ghi de|thay the|ap dung|luu) (?=.{0,150}$).*\\b(?:thuc don|goi y|hom nay|ngay mai)\\b.*$");
    private static final Pattern TODAY = Pattern.compile("\\bhom nay\\b");
    private static final Pattern TOMORROW = Pattern.compile("\\bngay mai\\b");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/uuuu");

    enum Kind { APPLY, CONFIRM, KEEP }
    record Command(Kind kind, LocalDate date, UUID reviewOf) {}
    record Review(LocalDate date, UUID savedId, UUID candidateId) {}
    record Result(String reply, Review review) {}
    private record Day(UUID suggestedId, UUID savedId, UUID candidateId) {}

    private final JdbcTemplate db;
    private final MealPlans plans;

    ChatMealChanges(JdbcTemplate db, MealPlans plans) {
        this.db = db;
        this.plans = plans;
    }

    static Command command(String question, UUID reviewOf, LocalDate today) {
        String text = Normalizer.normalize(question.toLowerCase(Locale.ROOT), Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "").replace('đ', 'd').replaceAll("\\s+", " ").strip()
            .replaceFirst("[.!]+$", "");
        if (text.equals("xac nhan ghi de")) return new Command(Kind.CONFIRM, null, reviewOf);
        if (text.equals("giu thuc don hien tai") && reviewOf != null) return new Command(Kind.KEEP, null, reviewOf);
        if (reviewOf != null) throw ApiException.field("content", "Chọn xác nhận ghi đè hoặc giữ thực đơn hiện tại.");
        if (!APPLY.matcher(text).matches()) return null;
        boolean sameDay = TODAY.matcher(text).find();
        boolean nextDay = TOMORROW.matcher(text).find();
        return new Command(Kind.APPLY, sameDay == nextDay ? null : sameDay ? today : today.plusDays(1), null);
    }

    Result execute(UUID owner, UUID conversation, Command command, LocalDate today) {
        if (command.kind() != Kind.APPLY) return confirm(owner, conversation, command, today);
        if (command.date() == null) {
            return reply("Bạn muốn áp dụng gợi ý cho hôm nay hay ngày mai? Hãy ghi rõ một ngày trong yêu cầu.");
        }
        UUID jobId = db.query("""
            SELECT j.id
            FROM chat_messages m
            JOIN meal_plan_jobs j ON j.id=m.meal_job_id AND j.user_id=?
            WHERE m.conversation_id=? AND m.meal_action='CREATED'
            ORDER BY m.turn_index DESC LIMIT 1
            """, (rs, row) -> rs.getObject("id", UUID.class), owner, conversation)
            .stream().findFirst().orElse(null);
        var job = jobId == null ? null : plans.job(owner, jobId);
        if (job == null) return reply("Hội thoại này chưa có gợi ý để áp dụng. Bạn có thể nhờ mình tạo một gợi ý mới.");
        LocalDate date = command.date();
        String label = date.format(DATE);
        if (date.isBefore(job.startDate()) || !date.isBefore(job.startDate().plusDays(job.dayCount()))) {
            return reply("Gợi ý vừa tạo không có thực đơn cho ngày " + label + ". Hãy yêu cầu tạo gợi ý cho ngày này.");
        }
        if (!job.status().equals("SUCCEEDED")) {
            return reply(switch (job.status()) {
                case "QUEUED", "RUNNING" -> "Gợi ý đang được tạo. Bạn có thể yêu cầu áp dụng khi gợi ý hiển thị trong chat.";
                default -> "Tác vụ chưa tạo được thực đơn. Hãy thử tạo lại trước khi áp dụng.";
            });
        }
        var day = db.query("""
            SELECT d.id, c.saved_day_id, c.candidate_day_id
            FROM meal_plan_days d JOIN meal_plans p ON p.id=d.meal_plan_id
            LEFT JOIN meal_plan_calendar c ON c.date=d.date AND c.user_id=?
            WHERE p.generation_job_id=? AND d.date=?
            """, (rs, row) -> new Day(rs.getObject("id", UUID.class), rs.getObject("saved_day_id", UUID.class),
            rs.getObject("candidate_day_id", UUID.class)), owner, job.jobId(), date).stream().findFirst().orElse(null);
        if (day != null && day.suggestedId().equals(day.savedId())) {
            return reply("Gợi ý này đã được lưu vào lịch ngày " + label + ".");
        }
        if (day != null && job.chatDecision() == MealPlans.ChatDecision.PENDING) {
            if (day.savedId() != null) return review(date, day);
            try {
                plans.decideChatMeal(owner, job.jobId(), true, null);
                return reply("Đã lưu gợi ý vào lịch ngày " + label + ".");
            } catch (ApiException e) {
                return decisionConflict(e);
            }
        }
        if (day == null || day.savedId() == null || !day.suggestedId().equals(day.candidateId())) {
            return reply("Gợi ý này không còn chờ áp dụng cho ngày " + label + ". Hãy xem lại mục Thực đơn.");
        }
        return review(date, day);
    }

    private static Result review(LocalDate date, Day day) {
        return new Result("Ngày " + date.format(DATE) + " đã có thực đơn. Bạn có muốn thay thực đơn đang lưu bằng gợi ý vừa tạo không?",
            new Review(date, day.savedId(), day.suggestedId()));
    }

    private Result confirm(UUID owner, UUID conversation, Command command, LocalDate today) {
        if (command.reviewOf() == null) return reply("Hãy dùng nút Xác nhận ghi đè trong yêu cầu xem lại thực đơn.");
        var review = db.query("""
            SELECT meal_review_date, meal_review_saved_id, meal_review_candidate_id
            FROM (
                SELECT id, meal_review_date, meal_review_saved_id, meal_review_candidate_id
                FROM chat_messages WHERE conversation_id=? AND role='ASSISTANT'
                ORDER BY turn_index DESC LIMIT 1
            ) latest WHERE id=? AND meal_review_date IS NOT NULL
            """, (rs, row) -> new Review(rs.getObject("meal_review_date", LocalDate.class),
            rs.getObject("meal_review_saved_id", UUID.class), rs.getObject("meal_review_candidate_id", UUID.class)),
            conversation, command.reviewOf()).stream().findFirst().orElse(null);
        if (review == null || review.date().isBefore(today)) {
            return reply("Xác nhận này đã hết hiệu lực. Hãy yêu cầu áp dụng lại gợi ý cho ngày bạn muốn.");
        }
        UUID chatJob = db.query("""
            SELECT j.id FROM meal_plan_days d JOIN meal_plans p ON p.id=d.meal_plan_id
            JOIN meal_plan_jobs j ON j.id=p.generation_job_id
            WHERE d.id=? AND j.user_id=? AND j.chat_decision IS NOT NULL
            """, (rs, row) -> rs.getObject("id", UUID.class), review.candidateId(), owner).stream().findFirst().orElse(null);
        if (command.kind() == Kind.KEEP) return reply(chatJob == null
            ? "Mình sẽ giữ thực đơn hiện tại. Gợi ý vẫn nằm trong lịch để bạn xem lại."
            : "Mình sẽ giữ thực đơn hiện tại. Bạn vẫn có thể quyết định ở gợi ý trong hội thoại.");
        try {
            if (chatJob == null) plans.resolve(owner, review.date(), review.candidateId(), true, review.savedId());
            else plans.decideChatMeal(owner, chatJob, true, review.savedId());
        } catch (ApiException e) {
            return decisionConflict(e);
        }
        return reply("Đã ghi đè thực đơn ngày " + review.date().format(DATE) + " bằng gợi ý vừa tạo.");
    }

    private static Result decisionConflict(ApiException e) {
        return switch (e.code) {
            case "MEAL_PLAN_REVIEW_CHANGED", "MEAL_PLAN_EDIT_CONFLICT", "CHAT_MEAL_ALREADY_DECIDED" ->
                reply("Thực đơn hoặc gợi ý đã thay đổi. Hãy xem lại lịch hoặc yêu cầu ghi đè một lần nữa.");
            default -> throw e;
        };
    }

    private static Result reply(String text) { return new Result(text, null); }
}
