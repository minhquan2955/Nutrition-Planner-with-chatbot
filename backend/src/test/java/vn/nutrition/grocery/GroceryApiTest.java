package vn.nutrition.grocery;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.nutrition.rag.RagAi;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=grocery_v2_test",
    "spring.flyway.schemas=grocery_v2_test",
    "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class GroceryApiTest {
    private static final String GROCERY = "/api/v1/me/grocery-list";
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @MockitoBean RagAi ragAi;

    @BeforeEach
    void clean() {
        db.update("DELETE FROM meal_plan_calendar");
        db.update("DELETE FROM meal_plan_jobs");
        db.update("DELETE FROM sessions");
        db.update("DELETE FROM users");
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get(GROCERY)).andExpect(status().isUnauthorized());
    }

    @Test
    void aggregatesIngredientsAcrossSavedDaysAndIsolatesAccounts() throws Exception {
        Session alice = registerAndLogin("alice-grocery@example.com");
        Session bob = registerAndLogin("bob-grocery@example.com");
        LocalDate day1 = LocalDate.now(ZONE);
        LocalDate day2 = day1.plusDays(1);

        // Empty range
        mvc.perform(get(GROCERY).param("startDate", day1.toString()).param("dayCount", "7").cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.daysCovered").value(0))
            .andExpect(jsonPath("$.totalItems").value(0));

        // Pick an active recipe and save it on both day1 (1 serving) and day2 (2 servings) -> total 3 servings
        String recipeId = db.queryForObject("SELECT id::text FROM recipes WHERE status = 'ACTIVE' ORDER BY id LIMIT 1", String.class);
        saveManualMeal(alice, day1, recipeId, 1);
        saveManualMeal(alice, day2, recipeId, 2);

        String day1Body = mvc.perform(get(GROCERY)
                .param("startDate", day1.toString()).param("dayCount", "1")
                .cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.daysCovered").value(1))
            .andReturn().getResponse().getContentAsString();
        JsonNode oneDay = json.readTree(day1Body);
        assertThat(oneDay.get("totalItems").asInt()).isPositive();
        BigDecimal firstIngredientOneDay = new BigDecimal(oneDay.get("items").get(0).get("totalGrams").asText());

        String weekBody = mvc.perform(get(GROCERY)
                .param("startDate", day1.toString()).param("dayCount", "7")
                .cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.daysCovered").value(2))
            .andReturn().getResponse().getContentAsString();
        JsonNode sevenDays = json.readTree(weekBody);
        BigDecimal firstIngredientThreeServings = new BigDecimal(sevenDays.get("items").get(0).get("totalGrams").asText());
        assertThat(firstIngredientThreeServings).isEqualByComparingTo(firstIngredientOneDay.multiply(BigDecimal.valueOf(3)));
        assertThat(sevenDays.get("items").get(0).get("recipeNames").size()).isGreaterThanOrEqualTo(1);
        JsonNode usages = sevenDays.get("items").get(0).get("usages");
        assertThat(usages.size()).isEqualTo(2);
        assertThat(usages.get(0).get("date").asText()).isEqualTo(day1.toString());
        assertThat(usages.get(0).get("mealSlot").asText()).isEqualTo("BREAKFAST");
        assertThat(new BigDecimal(usages.get(0).get("grams").asText())).isEqualByComparingTo(firstIngredientOneDay);
        assertThat(new BigDecimal(usages.get(1).get("grams").asText())).isEqualByComparingTo(firstIngredientOneDay.multiply(BigDecimal.valueOf(2)));

        // Bob sees 0 items
        mvc.perform(get(GROCERY).param("startDate", day1.toString()).param("dayCount", "7").cookie(bob.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.daysCovered").value(0))
            .andExpect(jsonPath("$.totalItems").value(0));
    }

    private void saveManualMeal(Session user, LocalDate date, String recipeId, int servings) throws Exception {
        mvc.perform(put("/api/v1/meal-plans/calendar/" + date + "/manual")
                .cookie(user.cookie()).header("X-Session-Context", user.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "meals", List.of(Map.of(
                        "slot", "BREAKFAST",
                        "items", List.of(Map.of("recipeId", recipeId, "servings", servings))
                    ))
                ))))
            .andExpect(status().isOk());
    }

    private record Session(Cookie cookie, String ctx) {}

    private Session registerAndLogin(String email) throws Exception {
        mvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "email", email,
                    "password", "StrongPass123!",
                    "displayName", "Grocery Tester"
                ))))
            .andExpect(status().isCreated());

        var result = mvc.perform(post("/api/v1/auth/login").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "email", email,
                    "password", "StrongPass123!"
                ))))
            .andExpect(status().isOk())
            .andReturn();
        Cookie cookie = result.getResponse().getCookie("NUTRITION_SESSION");
        String ctx = json.readTree(result.getResponse().getContentAsString()).get("sessionContext").asText();
        return new Session(cookie, ctx);
    }
}
