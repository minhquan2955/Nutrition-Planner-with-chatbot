package vn.nutrition.admin;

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

import java.util.Map;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=admin_v2_test",
    "spring.flyway.schemas=admin_v2_test",
    "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class AdminOpsApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @MockitoBean RagAi ragAi;

    @BeforeEach
    void clean() {
        db.update("DELETE FROM food_lookup WHERE id LIKE 'custom-%'");
        db.update("DELETE FROM sessions");
        db.update("DELETE FROM users");
    }

    @Test
    void nonAdminAndAnonymousAreDenied() throws Exception {
        mvc.perform(get("/api/v1/admin/overview")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/admin/foods")).andExpect(status().isUnauthorized());

        Session normal = registerAndLogin("normal-admin-test@example.com", false);
        mvc.perform(get("/api/v1/admin/overview").cookie(normal.cookie())).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/users").cookie(normal.cookie())).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/foods").cookie(normal.cookie())).andExpect(status().isForbidden());
    }

    @Test
    void adminOverviewUserLockRevokesSessionAndFoodCrudWorks() throws Exception {
        Session admin = registerAndLogin("boss-admin@example.com", true);
        Session member = registerAndLogin("member-user@example.com", false);

        // Overview returns real counts
        mvc.perform(get("/api/v1/admin/overview").cookie(admin.cookie()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.totalUsers").value(2))
            .andExpect(jsonPath("$.activeUsers").value(2))
            .andExpect(jsonPath("$.adminUsers").value(1))
            .andExpect(jsonPath("$.totalFoods").isNumber());

        // Self-lock is forbidden
        mvc.perform(patch("/api/v1/admin/users/" + admin.id() + "/status")
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "LOCKED"))))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.code").value("SELF_LOCK_FORBIDDEN"));

        // Lock member -> revokes member's active session immediately
        mvc.perform(patch("/api/v1/admin/users/" + member.id() + "/status")
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "LOCKED"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("LOCKED"));

        mvc.perform(get("/api/v1/auth/me").cookie(member.cookie()))
            .andExpect(status().isUnauthorized());

        // Unlock member -> login succeeds again
        mvc.perform(patch("/api/v1/admin/users/" + member.id() + "/status")
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("status", "ACTIVE"))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("ACTIVE"));

        mvc.perform(post("/api/v1/auth/login").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", "member-user@example.com", "password", "StrongPass123!"))))
            .andExpect(status().isOk());

        // Reject unsafe imageUrl
        mvc.perform(post("/api/v1/admin/foods")
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "name", "Món lỗi",
                    "preparationState", "Luộc",
                    "kcalPer100g", 120,
                    "proteinPer100g", 10,
                    "fatPer100g", 2,
                    "carbohydratePer100g", 15,
                    "imageUrl", "javascript:alert(1)"
                ))))
            .andExpect(status().isBadRequest());

        // Food CRUD: Create -> Update -> Delete
        String createdBody = mvc.perform(post("/api/v1/admin/foods")
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "name", "Ức gà áp chảo thử nghiệm",
                    "preparationState", "Áp chảo",
                    "kcalPer100g", 165,
                    "proteinPer100g", 31,
                    "fatPer100g", 3.6,
                    "carbohydratePer100g", 0,
                    "sourceTitle", "Bảng dinh dưỡng thử nghiệm",
                    "sourceLocator", "Trang 1",
                    "imageUrl", "/foods/items/food-001.png"
                ))))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.name").value("Ức gà áp chảo thử nghiệm"))
            .andReturn().getResponse().getContentAsString();
        String foodId = json.readTree(createdBody).get("id").asText();

        mvc.perform(put("/api/v1/admin/foods/" + foodId)
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "name", "Ức gà áp chảo đã sửa",
                    "preparationState", "Áp chảo ít dầu",
                    "kcalPer100g", 170,
                    "proteinPer100g", 31,
                    "fatPer100g", 4,
                    "carbohydratePer100g", 0,
                    "sourceTitle", "Bảng dinh dưỡng thử nghiệm",
                    "sourceLocator", "Trang 2",
                    "imageUrl", "/foods/items/food-001.png"
                ))))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("Ức gà áp chảo đã sửa"));

        mvc.perform(delete("/api/v1/admin/foods/" + foodId)
                .cookie(admin.cookie()).header("X-Session-Context", admin.ctx()).with(csrf()))
            .andExpect(status().isNoContent());
    }

    private record Session(String id, Cookie cookie, String ctx) {}

    private Session registerAndLogin(String email, boolean promoteAdmin) throws Exception {
        mvc.perform(post("/api/v1/auth/register").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of(
                    "email", email,
                    "password", "StrongPass123!",
                    "displayName", promoteAdmin ? "Admin User" : "Member User"
                ))))
            .andExpect(status().isCreated());
        if (promoteAdmin) {
            db.update("UPDATE users SET role = 'ADMIN' WHERE email = ?", email);
        }
        var res = mvc.perform(post("/api/v1/auth/login").with(csrf())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", "StrongPass123!"))))
            .andExpect(status().isOk()).andReturn();
        JsonNode body = json.readTree(res.getResponse().getContentAsString());
        return new Session(body.get("id").asText(), res.getResponse().getCookie("NUTRITION_SESSION"), body.get("sessionContext").asText());
    }
}
