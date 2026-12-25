package vn.nutrition.fooddiary;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.auth.Account;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/me/food-diary")
public class FoodDiaryController {
    private final FoodDiaryService service;

    public FoodDiaryController(FoodDiaryService service) {
        this.service = service;
    }

    @GetMapping
    public FoodDiaryService.DayDiary day(
        @AuthenticationPrincipal Account account,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date
    ) {
        return service.day(account, date);
    }

    @GetMapping("/summary")
    public FoodDiaryService.SummaryResponse summary(
        @AuthenticationPrincipal Account account,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
        @RequestParam(required = false) Integer days
    ) {
        return service.summary(account, endDate, days);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public FoodDiaryService.Entry create(
        @AuthenticationPrincipal Account account,
        @RequestBody FoodDiaryService.CreateFoodEntryRequest request
    ) {
        return service.addFromFoodLookup(account, request);
    }

    @PostMapping("/import-meal-plan")
    @ResponseStatus(HttpStatus.CREATED)
    public FoodDiaryService.DayDiary importMealPlan(
        @AuthenticationPrincipal Account account,
        @RequestBody(required = false) FoodDiaryService.ImportMealPlanRequest request
    ) {
        return service.importFromMealPlan(account, request);
    }

    @PatchMapping("/{id}")
    public FoodDiaryService.Entry update(
        @AuthenticationPrincipal Account account,
        @PathVariable UUID id,
        @RequestBody FoodDiaryService.UpdateEntryRequest request
    ) {
        return service.update(account, id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Account account, @PathVariable UUID id) {
        service.delete(account, id);
    }
}
