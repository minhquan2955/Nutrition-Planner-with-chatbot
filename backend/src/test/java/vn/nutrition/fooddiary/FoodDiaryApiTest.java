package vn.nutrition.fooddiary;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=fooddiary_v2_test",
    "spring.flyway.schemas=fooddiary_v2_test",
    "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class FoodDiaryApiTest {
    private static final String DIARY = "/api/v1/me/food-diary";
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @MockitoBean RagAi ragAi;

    @BeforeEach
    void clean() {
        db.update("DELETE FROM food_diary_entries");
        db.update("DELETE FROM meal_plan_calendar");
        db.update("DELETE FROM meal_plan_jobs");
        db.update("DELETE FROM sessions");
        db.update("DELETE FROM users");
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get(DIARY)).andExpect(status().isUnauthorized());
        mvc.perform(post(DIARY).with(csrf())
            .contentType(MediaType.APPLICATION_JSON)
            .content("{}"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void addUpdateDeleteAndSummaryCalculateExactNutritionAndImageUrl() throws Exception {
        Session user = registerAndLogin("diary1@example.com");
        LocalDate today = LocalDate.now(ZONE);

        String foodId = db.queryForObject("SELECT id FROM food_lookup ORDER BY id LIMIT 1", String.class);
        Map<String, Object> food = db.queryForMap(
            "SELECT kcal, protein_g, carbohydrate_g, fat_g, image_url FROM food_lookup WHERE id = ?", foodId);
        BigDecimal kcalPer100 = (BigDecimal) food.get("kcal");
        String expectedImageUrl = (String) food.get("image_url");

        String createdBody = mvc.perform(post(DIARY)
                .cookie(user.cookie()).header("X-Session-Context", user.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "date", today.toString(),
                    "mealSlot", "BREAKFAST",
                    "foodLookupId", foodId,
                    "quantityGrams", 200,
                    "note", "Ăn sáng"
                ))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.sourceType").value("FOOD_LOOKUP"))
            .andExpect(jsonPath("$.unit").value("GRAM"))
            .andExpect(jsonPath("$.imageUrl").value(expectedImageUrl))
            .andReturn().getResponse().getContentAsString();

        JsonNode created = json.readTree(createdBody);
        String entryId = created.get("id").asText();
        BigDecimal expected200 = kcalPer100.multiply(BigDecimal.valueOf(2)).setScale(2, java.math.RoundingMode.HALF_UP);
        assertThat(new BigDecimal(created.get("kcal").asText())).isEqualByComparingTo(expected200);

        // Update to 150g and move to LUNCH
        String updatedBody = mvc.perform(patch(DIARY + "/" + entryId)
                .cookie(user.cookie()).header("X-Session-Context", user.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "mealSlot", "LUNCH",
                    "quantityValue", 150,
                    "note", "Đổi sang trưa"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.mealSlot").value("LUNCH"))
            .andExpect(jsonPath("$.note").value("Đổi sang trưa"))
            .andReturn().getResponse().getContentAsString();
        BigDecimal expected150 = kcalPer100.multiply(new BigDecimal("1.5")).setScale(2, java.math.RoundingMode.HALF_UP);
        assertThat(new BigDecimal(json.readTree(updatedBody).get("kcal").asText())).isEqualByComparingTo(expected150);

        // Day query + 7-day summary
        mvc.perform(get(DIARY).param("date", today.toString()).cookie(user.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.entryCount").value(1))
            .andExpect(jsonPath("$.entries[0].imageUrl").value(expectedImageUrl));

        mvc.perform(get(DIARY + "/summary").param("endDate", today.toString()).param("days", "7").cookie(user.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.days").value(7))
            .andExpect(jsonPath("$.series.length()").value(7))
            .andExpect(jsonPath("$.series[6].entryCount").value(1));

        // Delete
        mvc.perform(delete(DIARY + "/" + entryId)
                .cookie(user.cookie()).header("X-Session-Context", user.ctx()).with(csrf()))
            .andExpect(status().isNoContent());

        mvc.perform(get(DIARY).param("date", today.toString()).cookie(user.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.entryCount").value(0));
    }

    @Test
    void importFromSavedMealPlanCreatesIndependentEntriesAndIsolatesAccounts() throws Exception {
        Session alice = registerAndLogin("alice-diary@example.com");
        Session bob = registerAndLogin("bob-diary@example.com");
        LocalDate today = LocalDate.now(ZONE);

        // No saved meal plan yet -> 404
        mvc.perform(post(DIARY + "/import-meal-plan")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("date", today.toString()))))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.code").value("MEAL_PLAN_NOT_FOUND"));

        // Save a manual meal plan for Alice
        String recipeId = db.queryForObject("SELECT id::text FROM recipes WHERE status = 'ACTIVE' ORDER BY id LIMIT 1", String.class);
        mvc.perform(put("/api/v1/meal-plans/calendar/" + today + "/manual")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "meals", List.of(Map.of(
                        "slot", "BREAKFAST",
                        "items", List.of(Map.of("recipeId", recipeId, "servings", 1))
                    ))
                ))))
            .andExpect(status().isOk());

        // Import into Alice's food diary
        String importedBody = mvc.perform(post(DIARY + "/import-meal-plan")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("date", today.toString()))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.entryCount").value(1))
            .andExpect(jsonPath("$.entries[0].sourceType").value("MEAL_PLAN"))
            .andExpect(jsonPath("$.entries[0].unit").value("SERVING"))
            .andReturn().getResponse().getContentAsString();

        JsonNode imported = json.readTree(importedBody);
        String aliceEntryId = imported.get("entries").get(0).get("id").asText();
        assertThat(new BigDecimal(imported.get("totals").get("kcal").asText())).isPositive();

        // Calling quick-log a second time replaces previous MEAL_PLAN entries instead of duplicating them
        String reimportedBody = mvc.perform(post(DIARY + "/import-meal-plan")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("date", today.toString()))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.entryCount").value(1))
            .andReturn().getResponse().getContentAsString();
        aliceEntryId = json.readTree(reimportedBody).get("entries").get(0).get("id").asText();

        // Bob cannot see, edit, or delete Alice's entry
        mvc.perform(get(DIARY).param("date", today.toString()).cookie(bob.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.entryCount").value(0));

        mvc.perform(patch(DIARY + "/" + aliceEntryId)
                .cookie(bob.cookie()).header("X-Session-Context", bob.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("quantityValue", 2))))
            .andExpect(status().isNotFound());

        mvc.perform(delete(DIARY + "/" + aliceEntryId)
                .cookie(bob.cookie()).header("X-Session-Context", bob.ctx()).with(csrf()))
            .andExpect(status().isNotFound());

        // Deleting Alice's diary entry does NOT affect her saved meal plan
        mvc.perform(delete(DIARY + "/" + aliceEntryId)
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf()))
            .andExpect(status().isNoContent());

        mvc.perform(get("/api/v1/meal-plans/calendar")
                .param("startDate", today.toString()).param("dayCount", "1")
                .cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$[0].saved.day.meals[0].items.length()").value(1));
    }

    private record Session(Cookie cookie, String ctx) {}

    private Session registerAndLogin(String email) throws Exception {
        mvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "email", email,
                    "password", "StrongPass123!",
                    "displayName", "Test User"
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
