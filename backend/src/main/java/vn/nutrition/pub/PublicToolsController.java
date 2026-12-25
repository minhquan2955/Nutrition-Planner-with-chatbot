package vn.nutrition.pub;

import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.nutrition.foodlookup.FoodLookupController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/public")
public class PublicToolsController {
    private final PublicToolsService service;

    public PublicToolsController(PublicToolsService service) {
        this.service = service;
    }

    @GetMapping("/foods")
    public List<FoodLookupController.Food> foods() {
        return service.foods();
    }

    @PostMapping("/calculator")
    public PublicToolsService.CalculatorResult calculate(@Valid @RequestBody PublicToolsService.CalculatorInput input) {
        return service.calculate(input);
    }
}
