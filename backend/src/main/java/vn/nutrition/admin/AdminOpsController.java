package vn.nutrition.admin;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.auth.Account;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminOpsController {
    private final AdminOpsService service;

    public AdminOpsController(AdminOpsService service) {
        this.service = service;
    }

    @GetMapping("/overview")
    public AdminOpsService.Overview overview() {
        return service.overview();
    }

    @GetMapping("/users")
    public List<AdminOpsService.UserSummary> users(
        @RequestParam(required = false) String q,
        @RequestParam(required = false) String status
    ) {
        return service.users(q, status);
    }

    @PatchMapping("/users/{id}/status")
    public AdminOpsService.UserSummary updateUserStatus(
        @AuthenticationPrincipal Account admin,
        @PathVariable UUID id,
        @RequestBody AdminOpsService.UpdateUserStatusRequest request
    ) {
        return service.updateUserStatus(admin, id, request);
    }

    @GetMapping("/foods")
    public List<AdminOpsService.AdminFood> foods(@RequestParam(required = false) String q) {
        return service.foods(q);
    }

    @PostMapping("/foods")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminOpsService.AdminFood createFood(@RequestBody AdminOpsService.FoodUpsertRequest request) {
        return service.createFood(request);
    }

    @PutMapping("/foods/{id}")
    public AdminOpsService.AdminFood updateFood(
        @PathVariable String id,
        @RequestBody AdminOpsService.FoodUpsertRequest request
    ) {
        return service.updateFood(id, request);
    }

    @DeleteMapping("/foods/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteFood(@PathVariable String id) {
        service.deleteFood(id);
    }
}
