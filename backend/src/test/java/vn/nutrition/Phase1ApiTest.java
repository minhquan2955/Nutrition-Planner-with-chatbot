package vn.nutrition;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import java.time.LocalDate;
import java.time.ZoneId;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.HashMap;
import java.util.UUID;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=phase1_dashboard_test",
    "spring.flyway.schemas=phase1_dashboard_test", "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class Phase1ApiTest {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    private final Map<String,String> sessionContexts=new HashMap<>();

    @BeforeEach void clean() {
        // Only the isolated phase1_dashboard_test schema is cleared; never the application schema.
        db.execute("TRUNCATE TABLE users CASCADE");
    }

    void register(String email) throws Exception {
        mvc.perform(post("/api/v1/auth/register").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", email, "password", "SecurePassword1!", "displayName", "Người dùng thử"))))
            .andExpect(status().isCreated()).andExpect(jsonPath("role").value("USER"))
            .andExpect(jsonPath("passwordHash").doesNotExist());
    }
    Cookie login(String email, String password) throws Exception {
        MvcResult r = mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", email, "password", password))))
            .andExpect(status().isOk()).andReturn();
        Cookie cookie = r.getResponse().getCookie("NUTRITION_SESSION");
        assertThat(cookie).isNotNull();
        assertThat(cookie.isHttpOnly()).isTrue();
        sessionContexts.put(cookie.getValue(),json.readTree(r.getResponse().getContentAsString()).path("sessionContext").asText());
        return cookie;
    }
    Map<String, Object> profile() {
        Map<String, Object> p = new HashMap<>();
        p.put("expectedVersion", 0); p.put("birthDate", LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusYears(30).toString());
        p.put("sexForFormula", "MALE"); p.put("heightCm", 175); p.put("weightKg", 70);
        p.put("activityLevel", "SEDENTARY"); p.put("goal", "MAINTAIN");
        return p;
    }
    MvcResult save(Cookie session, Map<String, Object> profile, int expectedStatus) throws Exception {
        return mvc.perform(put("/api/v1/me/profile").cookie(session).header("X-Session-Context",sessionContexts.get(session.getValue())).with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(profile))).andExpect(status().is(expectedStatus)).andReturn();
    }

    @Test void US01_TC01_registration_normalizes_email_and_rejects_duplicate() throws Exception {
        register(" Person@Example.com ");
        mvc.perform(post("/api/v1/auth/register").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", "person@example.com", "password", "SecurePassword1!", "displayName", "Trùng"))))
            .andExpect(status().isConflict());
        Cookie c = login("PERSON@example.com", "SecurePassword1!");
        mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isOk()).andExpect(jsonPath("email").value("person@example.com"));
        assertThat(db.queryForObject("SELECT password_hash FROM users", String.class)).startsWith("$2");
    }
    @Test void FR01_TC01_password_change_revokes_all_sessions_and_logout_revokes_session() throws Exception {
        register("a@example.com"); Cookie a=login("a@example.com", "SecurePassword1!"), b=login("a@example.com", "SecurePassword1!");
        mvc.perform(post("/api/v1/auth/change-password").cookie(a).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf()).contentType("application/json")
            .content("{\"currentPassword\":\"WrongPassword!\",\"newPassword\":\"ChangedPassword2!\"}")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/change-password").cookie(a).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf()).contentType("application/json")
            .content("{\"currentPassword\":\"SecurePassword1!\",\"newPassword\":\"ChangedPassword2!\"}")).andExpect(status().isNoContent());
        for (Cookie c : new Cookie[]{a,b}) mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType("application/json")
            .content("{\"email\":\"a@example.com\",\"password\":\"SecurePassword1!\"}")).andExpect(status().isUnauthorized());
        Cookie c=login("a@example.com","ChangedPassword2!");
        mvc.perform(post("/api/v1/auth/logout").cookie(c).header("X-Session-Context",sessionContexts.get(c.getValue())).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isUnauthorized());
    }
    @Test void NFR04_TC02_login_issues_signed_jwt_and_rejects_invalid_signature() throws Exception {
        register("a@example.com");
        Cookie cookie = login("a@example.com", "SecurePassword1!");
        String[] parts = cookie.getValue().split("\\.", -1);
        assertThat(parts).hasSize(3);
        var decoder = Base64.getUrlDecoder();
        assertThat(json.readTree(decoder.decode(parts[0])).path("alg").asText()).isEqualTo("HS256");
        JsonNode claims = json.readTree(decoder.decode(parts[1]));
        assertThat(claims.path("sub").asText()).isEqualTo(db.queryForObject("SELECT id::text FROM users", String.class));
        assertThat(claims.path("jti").asText()).isEqualTo(sessionContexts.get(cookie.getValue()));
        assertThat(claims.path("exp").asLong() - claims.path("iat").asLong()).isEqualTo(8 * 60 * 60);
        mvc.perform(get("/api/v1/auth/me").cookie(cookie)).andExpect(status().isOk());

        byte[] signature = decoder.decode(parts[2]);
        signature[0] ^= 1;
        parts[2] = Base64.getUrlEncoder().withoutPadding().encodeToString(signature);
        String invalidJwt = String.join(".", parts);
        String invalidHash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
            .digest(invalidJwt.getBytes(StandardCharsets.UTF_8)));
        // A matching database record must never override signature validation.
        db.update("UPDATE sessions SET token_hash = ? WHERE id::text = ?", invalidHash, claims.path("jti").asText());
        mvc.perform(get("/api/v1/auth/me").cookie(new Cookie(cookie.getName(), invalidJwt)))
            .andExpect(status().isUnauthorized());
    }
    @Test void NFR04_TC01_csrf_required_and_locked_or_expired_session_rejected() throws Exception {
        mvc.perform(post("/api/v1/auth/register").contentType("application/json").content("{}"))
            .andExpect(status().isForbidden()).andExpect(jsonPath("traceId").isNotEmpty());
        register("a@example.com"); Cookie c=login("a@example.com","SecurePassword1!");
        db.update("UPDATE sessions SET expires_at = now() - interval '1 second'");
        mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isUnauthorized());
        c=login("a@example.com","SecurePassword1!"); db.update("UPDATE users SET status='LOCKED'");
        mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isUnauthorized());
    }
    @Test void US02_TC02_private_profile_isolated_and_optimistic_version_preserves_history() throws Exception {
        register("a@example.com"); register("b@example.com"); Cookie a=login("a@example.com","SecurePassword1!"), b=login("b@example.com","SecurePassword1!");
        Map<String,Object> p=profile(); save(a,p,200);
        mvc.perform(get("/api/v1/me/profile").cookie(b)).andExpect(status().isNotFound());
        String owner=db.queryForObject("SELECT id FROM users WHERE email='a@example.com'", String.class);
        mvc.perform(get("/api/v1/users/"+owner+"/profile").cookie(b)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/admin/accounts").cookie(b)).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/me/profile")).andExpect(status().isUnauthorized());
        p.put("userId",owner); save(b,p,400); p.remove("userId");
        p.put("expectedVersion",1); p.put("weightKg",75); save(a,p,200); save(a,p,409);
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles",Integer.class)).isEqualTo(2);
        assertThat(db.queryForObject("SELECT weight_kg FROM nutrition_profiles WHERE version=1",Double.class)).isEqualTo(70);
        assertThat(db.queryForObject("SELECT count(*) FROM calculation_snapshots",Integer.class)).isEqualTo(2);
        mvc.perform(get("/api/v1/me/profile").cookie(a)).andExpect(jsonPath("version").value(2)).andExpect(jsonPath("profile.weightKg").value(75));
        var today=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
        String history="/api/v1/me/metric-history";
        mvc.perform(get(history).cookie(a)).andExpect(jsonPath("points").isEmpty());
        for (int weight : new int[]{73,74}) {
            mvc.perform(put(history).cookie(a).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(Map.of("date",today,
                    "metric","WEIGHT","amount",weight,"profileVersion",weight-71))))
                .andExpect(status().isOk()).andExpect(jsonPath("profile.weightKg").value(weight));
        }
        mvc.perform(get(history).cookie(a)).andExpect(jsonPath("points.length()").value(1))
            .andExpect(jsonPath("points[0].amount").value(74));
        mvc.perform(get(history).cookie(b)).andExpect(jsonPath("points").isEmpty());
        String path="/api/v1/me/checklist";
        for (int index = 0; index < 3; index++) {
            mvc.perform(put(path).cookie(a).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(Map.of(
                    "date", today, "revision", 0, "index", index, "done", true))))
                .andExpect(status().isOk()).andExpect(jsonPath("streak").value(index == 2 ? 1 : 0));
        }
        mvc.perform(get(path).cookie(a)).andExpect(jsonPath("items[0].done").value(true));
        mvc.perform(get(path).cookie(b)).andExpect(jsonPath("streak").value(0));
    }

    @Test void US10_checklist_keeps_separate_streaks_and_resets_the_edited_list() throws Exception {
        register("checklist@example.com");
        Cookie owner = login("checklist@example.com", "SecurePassword1!");
        String context = sessionContexts.get(owner.getValue());
        String path = "/api/v1/me/checklist";
        var today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        var user = db.queryForObject("SELECT id FROM users WHERE email=?", UUID.class, "checklist@example.com");
        String legacy = "[{\"label\":\"Đi bộ\",\"done\":true}]";
        for (var day : List.of(today.minusDays(1), today)) {
            db.update("INSERT INTO daily_checklists(user_id, day, items, complete) VALUES (?, ?, ?::jsonb, true)", user, day, legacy);
        }
        var initial = mvc.perform(get(path).cookie(owner))
            .andExpect(jsonPath("items[0].label").value("Đi bộ"))
            .andExpect(jsonPath("streak").value(2))
            .andExpect(jsonPath("settings.reminderTime").value("20:00"))
            .andReturn();
        String active = json.readTree(initial.getResponse().getContentAsString()).path("settings").path("activeId").asText();
        UUID alternate = UUID.randomUUID();
        var templates = List.of(Map.of("id", active, "name", "Thói quen hằng ngày", "tasks", List.of("Đi bộ")),
            Map.of("id", alternate, "name", "Cuối tuần", "tasks", List.of("Chuẩn bị bữa sáng")));
        var settings = new HashMap<String, Object>();
        settings.put("version", 0);
        settings.put("activeId", active);
        settings.put("reminderTime", null);
        settings.put("templates", templates);
        mvc.perform(put(path + "/settings").cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(settings)))
            .andExpect(status().isOk()).andExpect(jsonPath("revision").value(0))
            .andExpect(jsonPath("streak").value(2)).andExpect(jsonPath("settings.reminderTime").isEmpty());
        settings.put("version", 1);
        settings.put("activeId", alternate);
        mvc.perform(put(path + "/settings").cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(settings)))
            .andExpect(status().isOk()).andExpect(jsonPath("revision").value(1))
            .andExpect(jsonPath("streak").value(0)).andExpect(jsonPath("items[0].done").value(false));
        mvc.perform(put(path).cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(Map.of(
                "date", today, "revision", 0, "index", 0, "done", true))))
            .andExpect(status().isConflict());
        mvc.perform(put(path).cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(Map.of(
                "date", today, "revision", 1, "index", 0, "done", true))))
            .andExpect(status().isOk()).andExpect(jsonPath("streak").value(1));
        settings.put("version", 2);
        settings.put("activeId", active);
        mvc.perform(put(path + "/settings").cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(settings)))
            .andExpect(status().isOk()).andExpect(jsonPath("revision").value(0))
            .andExpect(jsonPath("streak").value(2)).andExpect(jsonPath("items[0].done").value(true));
        settings.put("version", 3);
        settings.put("templates", List.of(templates.getFirst(),
            Map.of("id", alternate, "name", "Cuối tuần", "tasks", List.of("Đi chợ", "Chuẩn bị bữa sáng"))));
        mvc.perform(put(path + "/settings").cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(settings)))
            .andExpect(status().isOk()).andExpect(jsonPath("streak").value(2));
        settings.put("version", 4);
        settings.put("activeId", alternate);
        mvc.perform(put(path + "/settings").cookie(owner).header("X-Session-Context", context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(settings)))
            .andExpect(status().isOk()).andExpect(jsonPath("revision").value(2))
            .andExpect(jsonPath("streak").value(0)).andExpect(jsonPath("items[0].done").value(false));
    }
    @Test void US04_TC04_metrics_match_hand_calculation_and_rule_version() throws Exception {
        register("a@example.com"); Cookie a=login("a@example.com","SecurePassword1!"); save(a,profile(),200);
        mvc.perform(get("/api/v1/me/metrics").cookie(a)).andExpect(status().isOk())
            .andExpect(jsonPath("metrics.bmi").value(22.857)).andExpect(jsonPath("metrics.estimatedBmr").value(1648.75))
            .andExpect(jsonPath("metrics.tdee").value(1978.5)).andExpect(jsonPath("metrics.targetKcal").value(1978.5))
            .andExpect(jsonPath("metrics.proteinG").value(98.925)).andExpect(jsonPath("metrics.carbohydrateG").value(247.313))
            .andExpect(jsonPath("metrics.fatG").value(65.95)).andExpect(jsonPath("metrics.waterMl").value(2100))
            .andExpect(jsonPath("ruleVersion").value("phase1-v1"));
    }
    @Test void US02_account_details_persist_and_birth_date_recalculates_the_current_profile() throws Exception {
        register("a@example.com"); register("b@example.com");
        Cookie a=login("a@example.com","SecurePassword1!");
        Cookie b=login("b@example.com","SecurePassword1!");
        String context=sessionContexts.get(a.getValue());
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        String originalBirthDate=today.minusYears(30).toString();
        var update=Map.of("displayName","Tên mới","birthDate",originalBirthDate,"expectedProfileVersion",0);
        mvc.perform(put("/api/v1/auth/me").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(update))).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/v1/auth/me").cookie(b).header("X-Session-Context",context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(update)))
            .andExpect(status().isConflict()).andExpect(jsonPath("code").value("SESSION_CHANGED"));
        mvc.perform(put("/api/v1/auth/me").cookie(a).header("X-Session-Context",context).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(update)))
            .andExpect(status().isOk()).andExpect(jsonPath("account.displayName").value("Tên mới"))
            .andExpect(jsonPath("account.birthDate").value(originalBirthDate)).andExpect(jsonPath("profile").isEmpty());
        mvc.perform(get("/api/v1/auth/me").cookie(a)).andExpect(jsonPath("birthDate").value(originalBirthDate));
        save(a,profile(),200);
        String newBirthDate=today.minusYears(35).toString();
        String details=json.writeValueAsString(Map.of("displayName","Tên đã cập nhật","birthDate",newBirthDate,"expectedProfileVersion",1));
        mvc.perform(put("/api/v1/auth/me").cookie(a).header("X-Session-Context",context).with(csrf())
            .contentType("application/json").content(details))
            .andExpect(status().isOk()).andExpect(jsonPath("account.email").value("a@example.com"))
            .andExpect(jsonPath("profile.version").value(2)).andExpect(jsonPath("profile.profile.birthDate").value(newBirthDate))
            .andExpect(jsonPath("profile.metrics.estimatedBmr").value(1623.75));
        mvc.perform(put("/api/v1/auth/me").cookie(a).header("X-Session-Context",context).with(csrf())
            .contentType("application/json").content(details))
            .andExpect(status().isConflict()).andExpect(jsonPath("code").value("PROFILE_CONFLICT"));
        assertThat(db.queryForObject("SELECT birth_date FROM nutrition_profiles WHERE version=1",LocalDate.class))
            .isEqualTo(originalBirthDate);
        mvc.perform(get("/api/v1/auth/me").cookie(b)).andExpect(jsonPath("displayName").value("Người dùng thử"));
    }
    @Test void US02_TC03_underage_profile_can_be_saved_without_adult_estimates() throws Exception {
        register("a@example.com"); Cookie a=login("a@example.com","SecurePassword1!");
        var p=profile();
        p.put("birthDate",LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusYears(18).plusDays(1).toString());
        save(a,p,200);
        mvc.perform(get("/api/v1/me/metrics").cookie(a)).andExpect(status().isOk())
            .andExpect(jsonPath("adult").value(false)).andExpect(jsonPath("metrics").isEmpty());
        assertThat(db.queryForObject("SELECT count(*) FROM calculation_snapshots",Integer.class)).isZero();
        var adult=profile();adult.put("expectedVersion",1);adult.put("birthDate",LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusYears(18).toString());
        save(a,adult,200);
        mvc.perform(get("/api/v1/me/metrics").cookie(a)).andExpect(jsonPath("adult").value(true)).andExpect(jsonPath("metrics").isNotEmpty());
    }
    @Test void US02_TC03_validation_rejects_invalid_measurements_and_future_birth_date() throws Exception {
        register("a@example.com"); Cookie a=login("a@example.com","SecurePassword1!"); Map<String,Object> p=profile();
        p.put("heightCm",0); p.put("weightKg",-1);
        JsonNode errors=json.readTree(save(a,p,400).getResponse().getContentAsString()).get("fieldErrors");
        assertThat(errors.has("heightCm")).isTrue(); assertThat(errors.has("weightKg")).isTrue();
        p=profile(); p.put("birthDate",LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1).toString()); save(a,p,400);
    }
    @Test void FR02_TC02_stale_tab_cannot_save_into_new_login_session() throws Exception {
        register("a@example.com"); register("b@example.com");
        Cookie a=login("a@example.com","SecurePassword1!"),b=login("b@example.com","SecurePassword1!");
        mvc.perform(put("/api/v1/me/profile").cookie(b).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(profile())))
            .andExpect(status().isConflict()).andExpect(jsonPath("code").value("SESSION_CHANGED"));
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles",Integer.class)).isZero();
    }
    @Test void US02_TC03_extreme_measurement_is_field_error_not_database_overflow() throws Exception {
        register("a@example.com"); Cookie a=login("a@example.com","SecurePassword1!");
        var p=profile();p.put("heightCm",0.001);
        var result=json.readTree(save(a,p,400).getResponse().getContentAsString());
        assertThat(result.get("fieldErrors").has("heightCm")).isTrue();
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles",Integer.class)).isZero();
    }
    @Test void US02_TC02_delete_current_profile_is_versioned_and_allows_recreation() throws Exception {
        register("a@example.com");Cookie a=login("a@example.com","SecurePassword1!");
        var p=profile();save(a,p,200);
        p.put("expectedVersion",1);p.put("weightKg",71);save(a,p,200);
        String context=sessionContexts.get(a.getValue());
        mvc.perform(delete("/api/v1/me/profile").param("expectedVersion","1").cookie(a)
            .header("X-Session-Context",context).with(csrf())).andExpect(status().isConflict());
        mvc.perform(delete("/api/v1/me/profile").param("expectedVersion","2").cookie(a)
            .header("X-Session-Context",context).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/v1/me/profile").cookie(a)).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/me/metrics").cookie(a)).andExpect(status().isNotFound());
        var recreated=save(a,profile(),200);
        assertThat(json.readTree(recreated.getResponse().getContentAsString()).path("version").asInt()).isEqualTo(3);
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles",Integer.class)).isEqualTo(3);
    }
    @Test void NFR09_TC02_concurrent_profile_saves_have_exactly_one_winner() throws Exception {
        register("a@example.com");Cookie a=login("a@example.com","SecurePassword1!");save(a,profile(),200);
        var start=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<Integer> task=()->{
                var p=profile();p.put("expectedVersion",1);start.await();
                return mvc.perform(put("/api/v1/me/profile").cookie(a).header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf())
                    .contentType("application/json").content(json.writeValueAsString(p))).andReturn().getResponse().getStatus();
            };
            var first=pool.submit(task);var second=pool.submit(task);start.countDown();
            assertThat(java.util.List.of(first.get(),second.get())).containsExactlyInAnyOrder(200,409);
        }
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles",Integer.class)).isEqualTo(2);
        assertThat(db.queryForObject("SELECT count(*) FROM nutrition_profiles WHERE is_current",Integer.class)).isEqualTo(1);
    }
    @Test void FR01_TC01_concurrent_login_cannot_survive_password_change_with_old_password() throws Exception {
        register("a@example.com");Cookie a=login("a@example.com","SecurePassword1!");
        var start=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var login=pool.submit(()->{start.await();return mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType("application/json")
                .content("{\"email\":\"a@example.com\",\"password\":\"SecurePassword1!\"}")).andReturn();});
            var change=pool.submit(()->{start.await();return mvc.perform(post("/api/v1/auth/change-password").cookie(a)
                .header("X-Session-Context",sessionContexts.get(a.getValue())).with(csrf()).contentType("application/json")
                .content("{\"currentPassword\":\"SecurePassword1!\",\"newPassword\":\"ChangedPassword2!\"}")).andReturn();});
            start.countDown();assertThat(change.get().getResponse().getStatus()).isEqualTo(204);
            var result=login.get().getResponse();assertThat(result.getStatus()).isIn(200,401);
            if(result.getStatus()==200) mvc.perform(get("/api/v1/auth/me").cookie(result.getCookie("NUTRITION_SESSION"))).andExpect(status().isUnauthorized());
        }
        assertThat(db.queryForObject("SELECT count(*) FROM sessions WHERE revoked_at IS NULL",Integer.class)).isZero();
    }
    @Test void target_weight_validates_by_goal_and_survives_daily_weight_update() throws Exception {
        register("goal@example.com");Cookie c=login("goal@example.com","SecurePassword1!");
        // MAINTAIN auto-fills targetWeightKg = weightKg when omitted
        var maintain=save(c,profile(),200);
        assertThat(json.readTree(maintain.getResponse().getContentAsString()).path("profile").path("targetWeightKg").decimalValue())
            .isEqualByComparingTo("70");
        // LOSE requires targetWeightKg < weightKg
        var missingTarget=profile();missingTarget.put("expectedVersion",1);missingTarget.put("goal","LOSE");
        save(c,missingTarget,400);
        var invalidLose=profile();invalidLose.put("expectedVersion",1);invalidLose.put("goal","LOSE");invalidLose.put("targetWeightKg",72);
        save(c,invalidLose,400);
        var validLose=profile();validLose.put("expectedVersion",1);validLose.put("goal","LOSE");validLose.put("targetWeightKg",65);
        var saved=save(c,validLose,200);
        assertThat(json.readTree(saved.getResponse().getContentAsString()).path("profile").path("targetWeightKg").decimalValue())
            .isEqualByComparingTo("65");
        // Logging today's weight at/below goal (64.5 kg) still succeeds and preserves targetWeightKg = 65
        var today=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toString();
        var updated=mvc.perform(put("/api/v1/me/metric-history").cookie(c)
            .header("X-Session-Context",sessionContexts.get(c.getValue())).with(csrf())
            .contentType("application/json")
            .content("{\"metric\":\"WEIGHT\",\"date\":\""+today+"\",\"amount\":64.5,\"profileVersion\":2}"))
            .andExpect(status().isOk()).andReturn();
        var node=json.readTree(updated.getResponse().getContentAsString());
        assertThat(node.path("profile").path("weightKg").decimalValue()).isEqualByComparingTo("64.5");
        assertThat(node.path("profile").path("targetWeightKg").decimalValue()).isEqualByComparingTo("65");
    }
    @Test void avatar_upload_fetch_validation_and_delete() throws Exception {
        register("avatar@example.com");Cookie c=login("avatar@example.com","SecurePassword1!");
        String ctx=sessionContexts.get(c.getValue());
        mvc.perform(get("/api/v1/me/avatar").cookie(c)).andExpect(status().isNotFound());
        // Reject non-image payload even if named .png
        var fake=new org.springframework.mock.web.MockMultipartFile("file","fake.png","image/png","<svg>bad</svg>".getBytes());
        mvc.perform(multipart("/api/v1/me/avatar").file(fake).cookie(c).header("X-Session-Context",ctx).with(csrf()))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("code").value("INVALID_AVATAR"));
        // Valid 1x1 PNG header bytes
        byte[] png=new byte[]{(byte)0x89,'P','N','G',0x0D,0x0A,0x1A,0x0A,0,0,0,0x0D,'I','H','D','R'};
        var valid=new org.springframework.mock.web.MockMultipartFile("file","avatar.png","image/png",png);
        var uploaded=mvc.perform(multipart("/api/v1/me/avatar").file(valid).cookie(c).header("X-Session-Context",ctx).with(csrf()))
            .andExpect(status().isOk()).andExpect(jsonPath("avatarUrl").isString()).andReturn();
        assertThat(json.readTree(uploaded.getResponse().getContentAsString()).path("avatarUrl").asText())
            .startsWith("/api/v1/me/avatar?v=");
        mvc.perform(get("/api/v1/me/avatar").cookie(c)).andExpect(status().isOk())
            .andExpect(header().string("Content-Type","image/png")).andExpect(content().bytes(png));
        mvc.perform(get("/api/v1/auth/me").cookie(c)).andExpect(status().isOk())
            .andExpect(jsonPath("avatarUrl").isString());
        mvc.perform(delete("/api/v1/me/avatar").cookie(c).header("X-Session-Context",ctx).with(csrf()))
            .andExpect(status().isOk()).andExpect(jsonPath("avatarUrl").isEmpty());
        mvc.perform(get("/api/v1/me/avatar").cookie(c)).andExpect(status().isNotFound());
    }
}
