package vn.nutrition.mealplan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import vn.nutrition.rag.RagAi;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=phase2_test",
    "spring.flyway.schemas=phase2_test", "app.demo-enabled=false"
})
@AutoConfigureMockMvc
class MealPlanApiTest {
    private static final String JOBS = "/api/v1/meal-plan-jobs";
    private static final String PLANS = "/api/v1/meal-plans";
    private static final String FOOD_LOOKUP = "/api/v1/food-lookup";
    private static final String VALID = """
        {"explanation":"Ba bữa với các món mẫu.",
         "meals":[
           {"slot":"BREAKFAST","items":[{"recipeId":"40000000-0000-0000-0000-000000000001","servings":1.5},
             {"recipeId":"40000000-0000-0000-0000-000000000002","servings":0.25}]},
           {"slot":"LUNCH","items":[{"recipeId":"40000000-0000-0000-0000-000000000002","servings":1},
             {"recipeId":"40000000-0000-0000-0000-000000000001","servings":0.25},
             {"recipeId":"40000000-0000-0000-0000-000000000013","servings":0.25}]},
           {"slot":"DINNER","items":[{"recipeId":"40000000-0000-0000-0000-000000000003","servings":2},
             {"recipeId":"40000000-0000-0000-0000-000000000001","servings":0.25},
             {"recipeId":"40000000-0000-0000-0000-000000000013","servings":0.25}]}
         ]}
        """;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;
    @MockitoBean OpenAiMealPlanner ai;
    @MockitoBean RagAi rag;

    record Session(Cookie cookie, String context) {}

    @BeforeEach void reset() {
        db.execute("TRUNCATE TABLE users CASCADE");
        when(ai.modelName()).thenReturn("test-model");
    }

    @Test void US03_TC05_recipe_kcal_matches_documented_ingredients() throws Exception {
        Session user = login("catalog@example.com");
        mvc.perform(get("/api/v1/recipes").cookie(user.cookie()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(24))
            .andExpect(jsonPath("$[?(@.name == 'Cam' && @.dessert == true)].kcalPerServing").value(38.0))
            .andExpect(jsonPath("$[?(@.name == 'Ức gà nướng không sốt, bỏ da')].kcalPerServing").value(211.2))
            .andExpect(jsonPath("$[?(@.name == 'Đu đủ chín' && @.dessert == true)].kcalPerServing").value(33.0))
            .andExpect(jsonPath("$[?(@.name == 'Phở bò đơn giản')].kcalPerServing").value(391.5))
            .andExpect(jsonPath("$[?(@.name == 'Phở bò đơn giản')].ingredients[?(@.name == 'Bánh phở tươi')].kcalPer100g").value(143.0));
    }

    @Test void foodLookupRequiresAuthentication() throws Exception {
        mvc.perform(get(FOOD_LOOKUP)).andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test @Transactional
    void foodLookupReturnsSortedPer100gValuesWithoutProvenance() throws Exception {
        Session user = login("food-lookup@example.com");
        byte[] seededResponse = mvc.perform(get(FOOD_LOOKUP).cookie(user.cookie())).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsByteArray();
        var seededFoods = json.readTree(seededResponse).valueStream().toList();
        assertThat(seededFoods)
            .anySatisfy(food -> {
                assertThat(food.path("name").asText()).isEqualTo("Phở bò chín");
                assertThat(food.path("preparationState").asText()).isEqualTo("Đã chế biến");
                assertThat(food.path("kcalPer100g").decimalValue()).isEqualByComparingTo("73");
                assertThat(food.path("proteinPer100g").decimalValue()).isEqualByComparingTo("5.2");
                assertThat(food.path("fatPer100g").decimalValue()).isEqualByComparingTo("0.9");
                assertThat(food.path("carbohydratePer100g").decimalValue()).isEqualByComparingTo("11.1");
            }).hasSizeGreaterThanOrEqualTo(70)
            .anySatisfy(food -> {
                assertThat(food.path("name").asText()).isEqualTo("Gạo nếp cái");
                assertThat(food.path("kcalPer100g").decimalValue()).isEqualByComparingTo("344");
                assertThat(food.path("proteinPer100g").decimalValue()).isEqualByComparingTo("8.6");
            }).anySatisfy(food -> {
                assertThat(food.path("name").asText()).isEqualTo("Bánh phở tươi");
                assertThat(food.path("kcalPer100g").decimalValue()).isEqualByComparingTo("143");
            }).anySatisfy(food -> {
                assertThat(food.path("id").asText()).isEqualTo("usda-fdc-2705968");
                assertThat(food.path("kcalPer100g").decimalValue()).isEqualByComparingTo("176");
                assertThat(food.path("proteinPer100g").decimalValue()).isEqualByComparingTo("29.62");
                assertThat(food.path("fatPer100g").decimalValue()).isEqualByComparingTo("5.45");
                assertThat(food.path("carbohydratePer100g").decimalValue()).isZero();
            }).anySatisfy(food -> {
                assertThat(food.path("id").asText()).isEqualTo("mext-2023-07109");
                assertThat(food.path("kcalPer100g").decimalValue()).isEqualByComparingTo("33");
                assertThat(food.path("carbohydratePer100g").decimalValue()).isEqualByComparingTo("9.5");
            });
        db.update("""
            INSERT INTO food_lookup
                (id, name, preparation_state, kcal, protein_g, fat_g, carbohydrate_g, source_title, source_locator)
            VALUES
                ('lookup-test-b', 'Z Test food', NULL, NULL, NULL, NULL, NULL, 'Test source', 'Test entry'),
                ('lookup-test-a', 'A Test food', 'Raw', 12.5, 2, 0, 3.5, 'Test source', 'Test entry')
            """);

        String response = mvc.perform(get(FOOD_LOOKUP).cookie(user.cookie())).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString();
        var fixtures = json.readTree(response).valueStream()
            .filter(food -> food.path("id").asText().startsWith("lookup-test-"))
            .toList();

        assertThat(fixtures).extracting(food -> food.path("id").asText())
            .containsExactly("lookup-test-a", "lookup-test-b");
        assertThat(fixtures.getFirst().properties()).extracting(Map.Entry::getKey)
            .containsExactlyInAnyOrder("id", "name", "preparationState", "kcalPer100g", "proteinPer100g",
                "fatPer100g", "carbohydratePer100g", "imageUrl");
        assertThat(fixtures.getFirst().path("name").asText()).isEqualTo("A Test food");
        assertThat(fixtures.getFirst().path("preparationState").asText()).isEqualTo("Raw");
        assertThat(fixtures.getFirst().path("kcalPer100g").decimalValue()).isEqualByComparingTo("12.5");
        assertThat(fixtures.getFirst().path("proteinPer100g").decimalValue()).isEqualByComparingTo("2");
        assertThat(fixtures.getFirst().path("fatPer100g").decimalValue()).isEqualByComparingTo("0");
        assertThat(fixtures.getFirst().path("carbohydratePer100g").decimalValue()).isEqualByComparingTo("3.5");
        assertThat(fixtures.getLast().path("preparationState").isNull()).isTrue();
        assertThat(fixtures.getLast().path("kcalPer100g").isNull()).isTrue();
        assertThat(fixtures.getLast().path("proteinPer100g").isNull()).isTrue();
        assertThat(fixtures.getLast().path("fatPer100g").isNull()).isTrue();
        assertThat(fixtures.getLast().path("carbohydratePer100g").isNull()).isTrue();
    }

    @Test void US06_TC05_job_retries_and_saves_only_a_complete_private_suggestion() throws Exception {
        Session user = login("plan@example.com");
        Session other = login("other@example.com");
        saveProfile(user, 30);
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(null, 12, 1)).thenAnswer(invocation -> {
            var request = json.valueToTree(invocation.getArgument(0, OpenAiMealPlanner.Request.class));
            assertThat(request.properties()).extracting(Map.Entry::getKey)
                .containsExactlyInAnyOrder("targetKcal", "goal", "recipes");
            assertThat(request.path("targetKcal").decimalValue()).isEqualByComparingTo("1978.5");
            assertThat(request.path("goal").textValue()).isEqualTo("MAINTAIN");
            assertThat(request.path("recipes").size()).isEqualTo(24);
            String mangoId = "40000000-0000-0000-0000-000000000019";
            assertThat(request.path("recipes").valueStream().toList()).anySatisfy(recipe -> {
                assertThat(recipe.path("recipeId").asText()).isEqualTo(mangoId);
                assertThat(recipe.path("dessert").asBoolean()).isTrue();
                assertThat(recipe.path("kcalPerServing").decimalValue()).isEqualByComparingTo("99");
            });
            return new OpenAiMealPlanner.Answer(VALID.replaceFirst("40000000-0000-0000-0000-000000000013", mangoId), 15, 30);
        });
        mvc.perform(get(JOBS + "/latest").cookie(user.cookie())).andExpect(status().isNoContent());
        String id = enqueue(user);
        mvc.perform(get(JOBS + "/" + id).cookie(other.cookie())).andExpect(status().isNotFound());
        var job = finished(user, id);
        assertThat(job.path("status").asText()).isEqualTo("SUCCEEDED");
        String planId = job.path("mealPlanId").asText();
        mvc.perform(get(PLANS + "/" + planId).cookie(other.cookie())).andExpect(status().isNotFound());
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("id").value(planId)).andExpect(jsonPath("targetKcal").value(1978.5))
            .andExpect(jsonPath("totalKcal").value(816.75)).andExpect(jsonPath("meals.length()").value(3))
            .andExpect(jsonPath("meals[0].items.length()").value(2))
            .andExpect(jsonPath("meals[1].items.length()").value(3))
            .andExpect(jsonPath("meals[1].items[?(@.recipeName == 'Xoài tươi')].kcal").value(24.75))
            .andExpect(jsonPath("meals[2].items.length()").value(3))
            .andExpect(jsonPath("meals[0].items[0].kcal").value(116.25));
        assertThat(db.queryForMap("SELECT attempt_count, input_tokens, output_tokens FROM meal_plan_jobs WHERE id=?", UUID.fromString(id)))
            .containsAllEntriesOf(Map.of("attempt_count", 2, "input_tokens", 27L, "output_tokens", 31L));
    }

    @Test void US06_TC06_retries_at_most_three_times_without_saving_invalid_suggestion() throws Exception {
        Session user = login("invalid@example.com");
        saveProfile(user, 30);
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(VALID.replace("1.5", "6"), 1, 1));
        String id = enqueue(user);
        var job = finished(user, id);
        assertThat(job.path("status").asText()).isEqualTo("FAILED");
        assertThat(job.path("mealPlanId").isNull()).isTrue();
        assertThat(db.queryForObject("SELECT attempt_count FROM meal_plan_jobs WHERE id=?", Integer.class, UUID.fromString(id))).isEqualTo(3);
        assertThat(db.queryForObject("SELECT count(*) FROM meal_plans", Integer.class)).isZero();
    }

    @Test void weeklyChatJobAndExplicitRetryKeepStableReferences() throws Exception {
        Session user = login("weekly@example.com");
        Session other = login("weekly-other@example.com");
        saveProfile(user, 30);
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(null, 1, 1));
        String conversation = json.readTree(mvc.perform(post("/api/v1/conversations").cookie(user.cookie())
            .header("X-Session-Context", user.context()).with(csrf()).contentType("application/json")
            .content("{\"title\":\"Thực đơn tuần\"}")).andExpect(status().isCreated()).andReturn().getResponse()
            .getContentAsString()).path("id").asText();
        String path = "/api/v1/conversations/" + conversation;
        when(rag.route(any(), any(), any(), any())).thenReturn(json.createObjectNode()
            .put("action", "PLAN").put("question", "Bánh phở có bao nhiêu kcal?").put("days", 7)
            .put("startDate", "").putNull("targetKcal"));
        Map<String, String> question = Map.of("content", "Tạo thực đơn bảy ngày và cho biết kcal của bánh phở",
            "requestId", UUID.randomUUID().toString());
        var first = postChat(user, path + "/messages", question);
        String original = first.at("/messages/1/mealAction/jobId").asText();
        assertThat(first.at("/messages/1/mealAction/kind").asText()).isEqualTo("CREATED");
        assertThat(first.at("/messages/1/content").asText()).contains("Chưa đủ căn cứ");
        assertThat(postChat(user, path + "/messages", question).at("/messages/1/mealAction/jobId").asText()).isEqualTo(original);
        assertThat(finished(user, original).path("status").asText()).isEqualTo("FAILED");

        var day = json.createObjectNode().set("meals", json.readTree(VALID).path("meals"));
        String repeated = json.createObjectNode().put("explanation", "Thực đơn bảy ngày")
            .set("days", json.valueToTree(Collections.nCopies(7, day))).toString();
        String output = variedWeek(VALID);
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(repeated, 1, 1)).thenAnswer(invocation -> {
            assertThat(invocation.getArgument(0, OpenAiMealPlanner.Request.class).dayCount()).isEqualTo(7);
            return new OpenAiMealPlanner.Answer(output, 1, 1);
        });
        Map<String, String> retry = Map.of("assistantMessageId", first.at("/messages/1/id").asText(),
            "requestId", UUID.randomUUID().toString());
        mvc.perform(post(path + "/meal-retries").cookie(other.cookie()).header("X-Session-Context", other.context()).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(retry))).andExpect(status().isNotFound());
        var retried = postChat(user, path + "/meal-retries", retry);
        String retryJob = retried.at("/messages/3/mealAction/jobId").asText();
        assertThat(retryJob).isNotEmpty().isNotEqualTo(original);
        assertThat(postChat(user, path + "/meal-retries", retry).at("/messages/3/mealAction/jobId").asText()).isEqualTo(retryJob);
        var completed = finished(user, retryJob);
        assertThat(completed.path("status").asText()).isEqualTo("SUCCEEDED");
        String planId = completed.path("mealPlanId").asText();
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(planId)).andExpect(jsonPath("$.days.length()").value(7))
            .andExpect(jsonPath("$.days[6].meals.length()").value(3))
            .andExpect(jsonPath("$.days[0].totalKcal").value(816.25))
            .andExpect(jsonPath("$.days[6].meals[0].items[0].recipeId").value("40000000-0000-0000-0000-000000000009"));
        mvc.perform(get(PLANS + "/" + planId).cookie(other.cookie())).andExpect(status().isNotFound());
        mvc.perform(get(path).cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.messages[1].mealAction.jobId").value(original))
            .andExpect(jsonPath("$.messages[3].mealAction.jobId").value(retryJob));
        assertThat(db.queryForObject("SELECT count(*) FROM meal_plan_jobs", Integer.class)).isEqualTo(2);
        assertThat(db.queryForObject("SELECT attempt_count FROM meal_plan_jobs WHERE id=?", Integer.class,
            UUID.fromString(retryJob))).isEqualTo(2);
    }

    @Test void chatDayRequiresTheOwnersDecisionAndProtectsConcurrentCalendarEdits() throws Exception {
        Session user = login("chat-decision@example.com");
        Session other = login("chat-decision-other@example.com");
        saveProfile(user, 30);
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(VALID, 1, 1));
        when(rag.route(any(), any(), any(), any())).thenReturn(json.createObjectNode()
            .put("action", "PLAN").put("question", "").put("days", 1)
            .put("startDate", "").putNull("targetKcal"));
        String conversation = json.readTree(mvc.perform(post("/api/v1/conversations").cookie(user.cookie())
            .header("X-Session-Context", user.context()).with(csrf()).contentType("application/json")
            .content("{\"title\":\"Gợi ý một ngày\"}")).andExpect(status().isCreated()).andReturn().getResponse()
            .getContentAsString()).path("id").asText();
        String messages = "/api/v1/conversations/" + conversation + "/messages";
        String question = "Tạo thực đơn hôm nay";

        var first = postChat(user, messages, Map.of("content", question, "requestId", UUID.randomUUID().toString()));
        String rejected = first.at("/messages/1/mealAction/jobId").asText();
        assertThat(finished(user, rejected).path("chatDecision").asText()).isEqualTo("PENDING");
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isNoContent());
        mvc.perform(chatDecision(other, rejected, "{\"accept\":false}")).andExpect(status().isNotFound());
        mvc.perform(chatDecision(user, rejected, "{\"accept\":false}")).andExpect(status().isOk());
        mvc.perform(chatDecision(user, rejected, "{\"accept\":true}")).andExpect(status().isConflict());
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isNoContent());
        mvc.perform(get(JOBS + "/" + rejected).cookie(user.cookie())).andExpect(jsonPath("$.chatDecision").value("REJECTED"));

        var second = postChat(user, messages, Map.of("content", question, "requestId", UUID.randomUUID().toString()));
        String accepted = second.at("/messages/3/mealAction/jobId").asText();
        var completed = finished(user, accepted);
        for (int retry = 0; retry < 2; retry++) {
            mvc.perform(chatDecision(user, accepted, "{\"accept\":true}")).andExpect(status().isOk());
        }
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(completed.path("mealPlanId").asText()));

        var third = postChat(user, messages, Map.of("content", question, "requestId", UUID.randomUUID().toString()));
        String replacement = third.at("/messages/5/mealAction/jobId").asText();
        var replacementJob = finished(user, replacement);
        mvc.perform(chatDecision(user, replacement, "{\"accept\":true}")).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("MEAL_PLAN_EDIT_CONFLICT"));
        String savedDay = db.queryForObject("SELECT saved_day_id::text FROM meal_plan_calendar", String.class);
        mvc.perform(chatDecision(user, replacement, json.writeValueAsString(Map.of("accept", true, "expectedSavedId", savedDay))))
            .andExpect(status().isOk());
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value(replacementJob.path("mealPlanId").asText()));
    }

    private MockHttpServletRequestBuilder chatDecision(Session user, String job, String body) {
        return put(JOBS + "/" + job + "/chat-decision").cookie(user.cookie())
            .header("X-Session-Context", user.context()).with(csrf()).contentType("application/json").content(body);
    }

    private JsonNode postChat(Session user, String path, Map<String, String> body) throws Exception {
        return json.readTree(mvc.perform(post(path).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(body))).andExpect(status().isOk())
            .andReturn().getResponse().getContentAsString());
    }

    @Test void calendarKeepsSavedDaysUntilTheOwnerChoosesAReplacement() throws Exception {
        Session user = login("calendar@example.com");
        Session other = login("calendar-other@example.com");
        saveProfile(user, 30);
        var date = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(2);
        String calendar = PLANS + "/calendar";
        when(ai.generate(any())).thenReturn(new OpenAiMealPlanner.Answer(VALID, 1, 1),
            new OpenAiMealPlanner.Answer(variedWeek(VALID.replace("1.5", "2.5")), 1, 1),
            new OpenAiMealPlanner.Answer(VALID.replace("1.5", "2"), 1, 1));

        for (int duration : new int[]{1, 7}) {
            var response = mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(Map.of("startDate", date, "dayCount", duration))))
                .andExpect(status().isAccepted()).andReturn().getResponse();
            assertThat(finished(user, json.readTree(response.getContentAsString()).path("jobId").asText())
                .path("status").asText()).isEqualTo("SUCCEEDED");
        }
        String response = mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "7").cookie(user.cookie()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(7))
            .andExpect(jsonPath("$[0].saved.day.totalKcal").value(816.25))
            .andExpect(jsonPath("$[0].candidate.day.totalKcal").value(893.75))
            .andExpect(jsonPath("$[1].saved.day.meals[0].items[0].recipeId").value("40000000-0000-0000-0000-000000000004"))
            .andExpect(jsonPath("$[1].candidate").isEmpty()).andReturn().getResponse().getContentAsString();
        var savedDay = json.readTree(response).get(0);
        String candidateId = savedDay.at("/candidate/id").asText();
        String replacement = VALID.replace("1.5", "2").replaceFirst("40000000-0000-0000-0000-000000000001",
            "40000000-0000-0000-0000-000000000023");
        var manualEdit = json.createObjectNode().put("expectedSavedId", savedDay.at("/saved/id").asText())
            .set("meals", json.readTree(replacement).path("meals"));
        mvc.perform(put(calendar + "/" + date + "/manual").cookie(user.cookie())
            .header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(manualEdit.toString())).andExpect(status().isOk())
            .andExpect(jsonPath("$.saved.day.totalKcal").value(936))
            .andExpect(jsonPath("$.saved.day.meals[0].items[0].recipeName").value("Đậu nành non luộc"))
            .andExpect(jsonPath("$.saved.day.meals[0].items[0].kcal").value(236))
            .andExpect(jsonPath("$.candidate.id").value(candidateId));
        String staleDecision = json.writeValueAsString(Map.of("candidateId", candidateId, "overwrite", true,
            "expectedSavedId", savedDay.at("/saved/id").asText()));
        mvc.perform(put(calendar + "/" + date).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(staleDecision)).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("MEAL_PLAN_REVIEW_CHANGED"));
        String decision = json.writeValueAsString(Map.of("candidateId", candidateId, "overwrite", true));
        mvc.perform(put(calendar + "/" + date).cookie(other.cookie()).header("X-Session-Context", other.context()).with(csrf())
            .contentType("application/json").content(decision)).andExpect(status().isConflict());
        mvc.perform(put(calendar + "/" + date).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(decision)).andExpect(status().isNoContent());
        mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "1").cookie(user.cookie()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].saved.day.totalKcal").value(893.75))
            .andExpect(jsonPath("$[0].candidate").isEmpty());
        mvc.perform(put(calendar + "/" + date).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(decision)).andExpect(status().isConflict());

        var third = mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(Map.of("startDate", date, "dayCount", 1))))
            .andExpect(status().isAccepted()).andReturn().getResponse();
        assertThat(finished(user, json.readTree(third.getContentAsString()).path("jobId").asText())
            .path("status").asText()).isEqualTo("SUCCEEDED");
        String pending = mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "1").cookie(user.cookie()))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String keep = json.writeValueAsString(Map.of("candidateId", json.readTree(pending).at("/0/candidate/id").asText(), "overwrite", false));
        mvc.perform(put(calendar + "/" + date).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(keep)).andExpect(status().isNoContent());
        mvc.perform(get(PLANS + "/latest").cookie(user.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.days[0].totalKcal").value(893.75));
        mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "1").cookie(user.cookie()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].saved.day.totalKcal").value(893.75))
            .andExpect(jsonPath("$[0].candidate").isEmpty());
    }

    private String variedWeek(String firstDay) throws Exception {
        var week = json.createObjectNode().put("explanation", "Thực đơn bảy ngày");
        var days = week.putArray("days");
        days.addObject().set("meals", json.readTree(firstDay).path("meals"));
        for (int recipe = 4; recipe <= 9; recipe++) {
            String day = firstDay.replaceFirst("40000000-0000-0000-0000-000000000001",
                "40000000-0000-0000-0000-00000000000" + recipe);
            days.addObject().set("meals", json.readTree(day).path("meals"));
        }
        return week.toString();
    }

    @Test void manualCalendarDayWorksWithoutAiOrProfileAndRejectsStaleEdits() throws Exception {
        Session owner = login("manual@example.com");
        Session other = login("manual-other@example.com");
        when(ai.modelName()).thenReturn("");
        var date = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        String calendar = PLANS + "/calendar";
        String editPath = calendar + "/" + date + "/manual";
        String recipeId = "40000000-0000-0000-0000-000000000001";
        var body = json.createObjectNode().putNull("expectedSavedId");
        var item = body.putArray("meals").addObject().put("slot", "BREAKFAST")
            .putArray("items").addObject().put("recipeId", recipeId).put("servings", 0);
        mvc.perform(put(editPath).cookie(owner.cookie()).header("X-Session-Context", owner.context()).with(csrf())
            .contentType("application/json").content(body.toString())).andExpect(status().isBadRequest());
        item.put("servings", 2);
        var created = mvc.perform(put(editPath).cookie(owner.cookie()).header("X-Session-Context", owner.context()).with(csrf())
            .contentType("application/json").content(body.toString())).andExpect(status().isOk())
            .andExpect(jsonPath("$.saved.day.totalKcal").value(155))
            .andExpect(jsonPath("$.saved.day.targetKcal").isEmpty()).andReturn().getResponse();
        String savedId = json.readTree(created.getContentAsString()).at("/saved/id").asText();
        mvc.perform(get(PLANS + "/latest").cookie(owner.cookie())).andExpect(status().isOk())
            .andExpect(jsonPath("$.totalKcal").value(155));
        mvc.perform(get(PLANS + "/latest").cookie(other.cookie())).andExpect(status().isNoContent());
        body.put("expectedSavedId", savedId);
        item.put("servings", 1.5);
        mvc.perform(put(editPath).cookie(other.cookie()).header("X-Session-Context", other.context()).with(csrf())
            .contentType("application/json").content(body.toString())).andExpect(status().isConflict());
        mvc.perform(put(editPath).cookie(owner.cookie()).header("X-Session-Context", owner.context()).with(csrf())
            .contentType("application/json").content(body.toString())).andExpect(status().isOk())
            .andExpect(jsonPath("$.saved.day.totalKcal").value(116.25));
        mvc.perform(put(editPath).cookie(owner.cookie()).header("X-Session-Context", owner.context()).with(csrf())
            .contentType("application/json").content(body.toString())).andExpect(status().isConflict())
            .andExpect(jsonPath("$.code").value("MEAL_PLAN_EDIT_CONFLICT"));
        mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "1").cookie(owner.cookie()))
            .andExpect(status().isOk()).andExpect(jsonPath("$[0].saved.day.meals[0].items[0].servings").value(1.5));
        assertThat(db.queryForObject("SELECT count(*) FROM meal_plan_jobs", Integer.class)).isZero();
        assertThat(db.queryForObject("SELECT count(*) FROM meal_plans", Integer.class)).isEqualTo(2);
    }

    @Test void US06_TC14_discards_valid_result_after_deadline() throws Exception {
        Session user = login("timeout@example.com");
        saveProfile(user, 30);
        when(ai.generate(any())).thenAnswer(invocation -> {
            db.update("UPDATE meal_plan_jobs SET deadline_at=clock_timestamp() WHERE status='RUNNING'");
            return new OpenAiMealPlanner.Answer(VALID, 1, 1);
        });
        String id = enqueue(user);
        var job = finished(user, id);
        assertThat(job.path("status").asText()).isEqualTo("TIMED_OUT");
        assertThat(job.path("mealPlanId").isNull()).isTrue();
        assertThat(db.queryForObject("SELECT count(*) FROM meal_plans", Integer.class)).isZero();
    }

    @Test void US06_TC03_requires_adult_metrics_and_configured_ai() throws Exception {
        Session user = login("profile@example.com");
        mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf()))
            .andExpect(status().isConflict()).andExpect(jsonPath("code").value("PROFILE_REQUIRED"));
        saveProfile(user, 17);
        mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf()))
            .andExpect(status().isConflict()).andExpect(jsonPath("code").value("METRICS_REQUIRED"));
        Session adult = login("unconfigured@example.com");
        saveProfile(adult, 30);
        when(ai.modelName()).thenReturn("");
        mvc.perform(post(JOBS).cookie(adult.cookie()).header("X-Session-Context", adult.context()).with(csrf()))
            .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("code").value("MEAL_AI_NOT_CONFIGURED"));
    }

    @Test void manualSaveFromCandidateEditClearsPendingReview() throws Exception {
        Session user = login("resolve-edit@example.com");
        saveProfile(user, 30);
        var date = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(3);
        String calendar = PLANS + "/calendar";
        when(ai.generate(any())).thenReturn(
            new OpenAiMealPlanner.Answer(VALID, 1, 1),
            new OpenAiMealPlanner.Answer(VALID.replace("1.5", "2"), 1, 1));
        for (int i = 0; i < 2; i++) {
            var response = mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(Map.of("startDate", date, "dayCount", 1))))
                .andExpect(status().isAccepted()).andReturn().getResponse();
            assertThat(finished(user, json.readTree(response.getContentAsString()).path("jobId").asText())
                .path("status").asText()).isEqualTo("SUCCEEDED");
        }
        String dayJson = mvc.perform(get(calendar).param("startDate", date.toString()).param("dayCount", "1").cookie(user.cookie()))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var day = json.readTree(dayJson).get(0);
        String savedId = day.at("/saved/id").asText();
        String candidateId = day.at("/candidate/id").asText();
        assertThat(candidateId).isNotBlank();

        var manualEdit = json.createObjectNode()
            .put("expectedSavedId", savedId)
            .put("resolveCandidateId", candidateId);
        manualEdit.set("meals", json.readTree(VALID.replace("1.5", "2")).path("meals"));
        mvc.perform(put(calendar + "/" + date + "/manual").cookie(user.cookie())
            .header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(manualEdit.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.candidate").isEmpty());
    }

    private Session login(String email) throws Exception {
        var credentials = Map.of("email", email, "password", "SecurePassword1!");
        mvc.perform(post("/api/v1/auth/register").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(Map.of("email", email, "password", credentials.get("password"), "displayName", "Người dùng thử"))))
            .andExpect(status().isCreated());
        var response = mvc.perform(post("/api/v1/auth/login").with(csrf()).contentType("application/json")
            .content(json.writeValueAsString(credentials))).andExpect(status().isOk()).andReturn().getResponse();
        return new Session(response.getCookie("NUTRITION_SESSION"), json.readTree(response.getContentAsString()).path("sessionContext").asText());
    }

    private void saveProfile(Session user, int age) throws Exception {
        var profile = Map.of("expectedVersion", 0, "birthDate", LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).minusYears(age),
            "sexForFormula", "MALE", "heightCm", 175, "weightKg", 70, "activityLevel", "SEDENTARY", "goal", "MAINTAIN");
        mvc.perform(put("/api/v1/me/profile").cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf())
            .contentType("application/json").content(json.writeValueAsString(profile))).andExpect(status().isOk());
    }

    private String enqueue(Session user) throws Exception {
        var response = mvc.perform(post(JOBS).cookie(user.cookie()).header("X-Session-Context", user.context()).with(csrf()))
            .andExpect(status().isAccepted()).andReturn().getResponse();
        return json.readTree(response.getContentAsString()).path("jobId").asText();
    }

    private JsonNode finished(Session user, String id) throws Exception {
        long deadline = System.nanoTime() + java.time.Duration.ofSeconds(10).toNanos();
        do {
            var response = mvc.perform(get(JOBS + "/" + id).cookie(user.cookie())).andExpect(status().isOk()).andReturn().getResponse();
            var job = json.readTree(response.getContentAsString());
            if (!java.util.Set.of("QUEUED", "RUNNING").contains(job.path("status").asText())) return job;
            Thread.sleep(50);
        } while (System.nanoTime() < deadline);
        throw new AssertionError("Meal plan job did not finish");
    }
}
