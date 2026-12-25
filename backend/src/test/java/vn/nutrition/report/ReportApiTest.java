package vn.nutrition.report;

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
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=reports_v2_test",
    "spring.flyway.schemas=reports_v2_test",
    "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class ReportApiTest {
    private static final String REPORT = "/api/v1/me/reports/nutrition";
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @MockitoBean RagAi ragAi;

    @BeforeEach
    void clean() {
        db.update("DELETE FROM food_diary_entries");
        db.update("DELETE FROM metric_diary");
        db.update("DELETE FROM calculation_snapshots");
        db.update("DELETE FROM nutrition_profiles");
        db.update("DELETE FROM sessions");
        db.update("DELETE FROM users");
    }

    @Test
    void unauthenticatedRequestsAreRejected() throws Exception {
        mvc.perform(get(REPORT)).andExpect(status().isUnauthorized());
    }

    @Test
    void computesComplianceMacrosWeightTrendAndIsolatesUsers() throws Exception {
        Session alice = registerAndLogin("alice-report@example.com");
        Session bob = registerAndLogin("bob-report@example.com");
        LocalDate today = LocalDate.now(ZONE);

        // Save adult profile for Alice to obtain targetKcal
        String profileBody = mvc.perform(put("/api/v1/me/profile")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "expectedVersion", 0,
                    "birthDate", today.minusYears(25).toString(),
                    "sexForFormula", "MALE",
                    "heightCm", 175,
                    "weightKg", 70,
                    "activityLevel", "MODERATE",
                    "goal", "MAINTAIN"
                ))))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        BigDecimal targetKcal = new BigDecimal(json.readTree(profileBody).path("metrics").path("targetKcal").asText());

        // Empty week report -> zero fake data
        mvc.perform(get(REPORT).param("range", "week").param("endDate", today.toString()).cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.days").value(7))
            .andExpect(jsonPath("$.loggedDays").value(0))
            .andExpect(jsonPath("$.avgKcal").value(0))
            .andExpect(jsonPath("$.series.length()").value(7));

        // Pick a food and compute exact grams to hit ON_TARGET on day0 and UNDER on day-1
        Map<String, Object> food = db.queryForMap("SELECT id, kcal FROM food_lookup WHERE kcal >= 100 ORDER BY id LIMIT 1");
        String foodId = (String) food.get("id");
        BigDecimal kcalPer100 = (BigDecimal) food.get("kcal");
        BigDecimal gramsForTarget = targetKcal.multiply(BigDecimal.valueOf(100)).divide(kcalPer100, 0, java.math.RoundingMode.HALF_UP);

        logFood(alice, today, foodId, gramsForTarget); // ON_TARGET
        logFood(alice, today.minusDays(1), foodId, BigDecimal.valueOf(100)); // UNDER

        // Record two weight points (delta = -0.8 kg) and water
        mvc.perform(put("/api/v1/me/metric-history")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "metric", "WEIGHT",
                    "date", today.minusDays(2).toString(),
                    "amount", 70.8
                ))))
            .andExpect(status().isOk());
        mvc.perform(put("/api/v1/me/metric-history")
                .cookie(alice.cookie()).header("X-Session-Context", alice.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "metric", "WEIGHT",
                    "date", today.toString(),
                    "amount", 70.0,
                    "profileVersion", 1
                ))))
            .andExpect(status().isOk());

        // Verify week report
        String reportBody = mvc.perform(get(REPORT).param("range", "week").param("endDate", today.toString()).cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.loggedDays").value(2))
            .andExpect(jsonPath("$.onTargetDays").value(1))
            .andExpect(jsonPath("$.underTargetDays").value(1))
            .andExpect(jsonPath("$.overTargetDays").value(0))
            .andExpect(jsonPath("$.complianceRatePct").value(50.0))
            .andReturn().getResponse().getContentAsString();
        JsonNode report = json.readTree(reportBody);
        assertThat(new BigDecimal(report.get("weightDelta").asText())).isEqualByComparingTo("-0.80");
        BigDecimal sumPct = new BigDecimal(report.get("macroShare").get("proteinPct").asText())
            .add(new BigDecimal(report.get("macroShare").get("carbohydratePct").asText()))
            .add(new BigDecimal(report.get("macroShare").get("fatPct").asText()));
        assertThat(sumPct).isEqualByComparingTo("100.0");

        // Month report returns 30 days
        mvc.perform(get(REPORT).param("range", "month").param("endDate", today.toString()).cookie(alice.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.days").value(30))
            .andExpect(jsonPath("$.series.length()").value(30));

        // Invalid range -> 400
        mvc.perform(get(REPORT).param("range", "year").cookie(alice.cookie()))
            .andExpect(status().isBadRequest());

        // Bob sees empty report
        mvc.perform(get(REPORT).param("range", "week").param("endDate", today.toString()).cookie(bob.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.loggedDays").value(0))
            .andExpect(jsonPath("$.weightTrend.length()").value(0));
    }

    private void logFood(Session user, LocalDate date, String foodId, BigDecimal grams) throws Exception {
        mvc.perform(post("/api/v1/me/food-diary")
                .cookie(user.cookie()).header("X-Session-Context", user.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "date", date.toString(),
                    "mealSlot", "LUNCH",
                    "foodLookupId", foodId,
                    "quantityGrams", grams
                ))))
            .andExpect(status().isCreated());
    }

    private record Session(Cookie cookie, String ctx) {}

    private Session registerAndLogin(String email) throws Exception {
        mvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "email", email,
                    "password", "StrongPass123!",
                    "displayName", "Report Tester"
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
