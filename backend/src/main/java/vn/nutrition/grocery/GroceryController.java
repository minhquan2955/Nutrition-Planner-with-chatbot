package vn.nutrition.grocery;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.auth.Account;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/me/grocery-list")
public class GroceryController {
    private final GroceryService service;

    public GroceryController(GroceryService service) {
        this.service = service;
    }

    @GetMapping
    public GroceryService.GroceryListResponse list(
        @AuthenticationPrincipal Account account,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
        @RequestParam(required = false) Integer dayCount
    ) {
        return service.list(account, startDate, dayCount);
    }
}
