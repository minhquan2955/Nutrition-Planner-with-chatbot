package vn.nutrition.pub;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import vn.nutrition.rag.RagAi;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=public_v2_test",
    "spring.flyway.schemas=public_v2_test",
    "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class PublicToolsApiTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @MockitoBean RagAi ragAi;

    @Test
    void publicFoodsReturnsCatalogWithImagesWithoutAuthentication() throws Exception {
        String body = mvc.perform(get("/api/v1/public/foods"))
            .andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        JsonNode items = json.readTree(body);
        assertThat(items.size()).isGreaterThanOrEqualTo(207);
        assertThat(items.get(0).get("imageUrl").asText()).startsWith("/foods/items/");
        JsonNode pomeloDessert = items.valueStream()
            .filter(item -> item.path("id").asText().equals("vn2017-15045"))
            .findFirst().orElseThrow();
        assertThat(pomeloDessert.path("name").asText()).isEqualTo("Chè bưởi");
        assertThat(pomeloDessert.path("kcalPer100g").decimalValue()).isEqualByComparingTo("73");
    }

    @Test
    void publicCalculatorHandlesAdultBoundaryValidationAndLoggedInTab() throws Exception {
        LocalDate today = LocalDate.now(ZONE);

        // Exact 18th birthday -> adult=true with metrics
        mvc.perform(post("/api/v1/public/calculator").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "birthDate", today.minusYears(18).toString(),
                    "sexForFormula", "MALE",
                    "heightCm", 175,
                    "weightKg", 70,
                    "activityLevel", "MODERATE",
                    "goal", "MAINTAIN"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.adult").value(true))
            .andExpect(jsonPath("$.age").value(18))
            .andExpect(jsonPath("$.bmiCategory").value("Bình thường"))
            .andExpect(jsonPath("$.metrics.targetKcal").isNumber());

        // One day before 18th birthday -> adult=false, metrics=null
        mvc.perform(post("/api/v1/public/calculator").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "birthDate", today.minusYears(18).plusDays(1).toString(),
                    "sexForFormula", "FEMALE",
                    "heightCm", 160,
                    "weightKg", 52,
                    "activityLevel", "LIGHT",
                    "goal", "MAINTAIN"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.adult").value(false))
            .andExpect(jsonPath("$.metrics").doesNotExist());

        // Invalid input -> 400
        mvc.perform(post("/api/v1/public/calculator").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "birthDate", today.minusYears(25).toString(),
                    "sexForFormula", "MALE",
                    "heightCm", 0,
                    "weightKg", 70,
                    "activityLevel", "MODERATE",
                    "goal", "MAINTAIN"
                ))))
            .andExpect(status().isBadRequest());

        // Logged-in user posting to /public/calculator without X-Session-Context still gets 200
        String email = "pub-calc-" + java.util.UUID.randomUUID() + "@example.com";
        mvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", "StrongPass123!", "displayName", "Public User"))))
            .andExpect(status().isCreated());
        Cookie cookie = mvc.perform(post("/api/v1/auth/login").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", "StrongPass123!"))))
            .andExpect(status().isOk()).andReturn().getResponse().getCookie("NUTRITION_SESSION");

        mvc.perform(post("/api/v1/public/calculator").cookie(cookie).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "birthDate", today.minusYears(25).toString(),
                    "sexForFormula", "FEMALE",
                    "heightCm", 162,
                    "weightKg", 54,
                    "activityLevel", "LIGHT",
                    "goal", "LOSE"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.adult").value(true));
    }
}
