package vn.nutrition.mealplan;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
public class MealPlanController {
    private final MealPlans plans;
    private final MealCatalog catalog;

    MealPlanController(MealPlans plans, MealCatalog catalog) {
        this.plans = plans;
        this.catalog = catalog;
    }

    @GetMapping("/foods")
    public List<MealCatalog.Food> foods() {
        return catalog.foods();
    }

    @GetMapping("/recipes")
    public List<MealCatalog.Recipe> recipes() {
        return catalog.recipes();
    }

    @PostMapping("/meal-plan-jobs")
    public ResponseEntity<MealPlans.Job> create(@AuthenticationPrincipal Account account,
                                               @RequestBody(required = false) CalendarRequest request) {
        var job = plans.create(account, request == null ? null :
            new MealPlans.StartRequest(request.startDate(), request.dayCount(), null));
        return ResponseEntity.accepted().location(URI.create("/api/v1/meal-plan-jobs/" + job.jobId())).body(job);
    }

    record CalendarRequest(LocalDate startDate, int dayCount) {}
    record CalendarDecision(UUID candidateId, Boolean overwrite, UUID expectedSavedId) {}
    record ChatDecisionRequest(Boolean accept, UUID expectedSavedId) {}
    record ManualDay(UUID expectedSavedId, List<MealSuggestion.ManualMeal> meals, UUID resolveCandidateId) {}

    @GetMapping("/meal-plans/calendar")
    public List<MealPlans.CalendarDay> calendar(@AuthenticationPrincipal Account account,
                                               @RequestParam LocalDate startDate, @RequestParam int dayCount) {
        return plans.calendar(account.id(), startDate, dayCount);
    }

    @PutMapping("/meal-plans/calendar/{date}")
    public ResponseEntity<Void> resolve(@AuthenticationPrincipal Account account, @PathVariable LocalDate date,
                                        @RequestBody CalendarDecision decision) {
        if (decision.candidateId() == null || decision.overwrite() == null) {
            throw ApiException.field("candidateId", "Hãy chọn thực đơn muốn giữ lại.");
        }
        plans.resolve(account.id(), date, decision.candidateId(), decision.overwrite(), decision.expectedSavedId());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/meal-plans/calendar/{date}/manual")
    public MealPlans.CalendarDay saveManual(@AuthenticationPrincipal Account account, @PathVariable LocalDate date,
                                           @RequestBody ManualDay request) {
        return plans.saveManual(account.id(), date, request.expectedSavedId(), request.meals(), request.resolveCandidateId());
    }

    @GetMapping("/meal-plan-jobs/latest")
    public ResponseEntity<MealPlans.Job> latestJob(@AuthenticationPrincipal Account account) {
        var job = plans.job(account.id(), null);
        return job == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(job);
    }

    @GetMapping("/meal-plan-jobs/{id}")
    public MealPlans.Job job(@AuthenticationPrincipal Account account, @PathVariable UUID id) {
        var job = plans.job(account.id(), id);
        if (job == null) throw new ApiException(404, "MEAL_JOB_NOT_FOUND", "Không tìm thấy tác vụ tạo gợi ý.");
        return job;
    }

    @PutMapping("/meal-plan-jobs/{id}/chat-decision")
    public MealPlans.ChatDecision decideChatMeal(@AuthenticationPrincipal Account account, @PathVariable UUID id,
                                                @RequestBody ChatDecisionRequest request) {
        if (request.accept() == null) throw ApiException.field("accept", "Hãy chấp nhận hoặc từ chối đề xuất.");
        return plans.decideChatMeal(account.id(), id, request.accept(), request.expectedSavedId());
    }

    @GetMapping("/meal-plans/latest")
    public ResponseEntity<MealPlans.Plan> latestPlan(@AuthenticationPrincipal Account account) {
        var plan = plans.latestSaved(account.id());
        return plan == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(plan);
    }

    @GetMapping("/meal-plans/{id}")
    public MealPlans.Plan plan(@AuthenticationPrincipal Account account, @PathVariable UUID id) {
        var plan = plans.plan(account.id(), id);
        if (plan == null) throw new ApiException(404, "MEAL_PLAN_NOT_FOUND", "Không tìm thấy gợi ý đã lưu.");
        return plan;
    }
}
