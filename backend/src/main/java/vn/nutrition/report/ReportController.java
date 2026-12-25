package vn.nutrition.report;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.auth.Account;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/me/reports")
public class ReportController {
    private final ReportService service;

    public ReportController(ReportService service) {
        this.service = service;
    }

    @GetMapping("/nutrition")
    public ReportService.NutritionReport nutrition(
        @AuthenticationPrincipal Account account,
        @RequestParam(required = false, defaultValue = "week") String range,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        return service.nutrition(account, range, endDate);
    }
}
