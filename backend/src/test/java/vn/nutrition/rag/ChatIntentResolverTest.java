package vn.nutrition.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import java.time.Duration;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class ChatIntentResolverTest {
    private final ObjectMapper json = new ObjectMapper();
    private final LocalDate today = LocalDate.of(2026, 12, 6);

    @ParameterizedTest
    @CsvSource({
        "Xin chào NutriPlan!, GREETING", "hello bạn ơi, GREETING", "alo alo, GREETING",
        "Ban khoe khong?, CHECK_IN", "Mình khỏe, GOOD_MOOD", "Hôm nay mình hơi buồn, LOW_MOOD",
        "Nói chuyện với mình được không?, CHAT", "Bạn tạo thực đơn được không?, HELP",
        "Bạn hiểu sai ý mình rồi, REPHRASE", "Tạm biệt bạn!, GOODBYE", "Cảm ơn nhiều, THANKS"
    })
    void US07_recognizesStandaloneConversationWithoutModel(String message, String expected) {
        var ai = mock(RagAi.class);
        var result = new ChatIntentResolver(ai).resolve(message, List.of(), today, Duration.ofSeconds(1));
        assertThat(result.notice().name()).isEqualTo(expected);
        assertThat(result.mealRequest()).isNull();
        verifyNoInteractions(ai);
    }

    @Test void US07_doesNotConvertBareAgreementIntoAPlanOrLoseARestriction() {
        var ai = mock(RagAi.class);
        var resolver = new ChatIntentResolver(ai);
        for (var outcome : List.of("RESTRICTED", "SCHEDULE", "CLARIFY")) {
            var history = List.of(new RagAi.RecentTurn("Yêu cầu trước", outcome));
            assertThat(resolver.resolve("OK nhé", history, today, Duration.ofSeconds(1)).notice().name())
                .isEqualTo(outcome);
        }
        verifyNoInteractions(ai);
    }

    @Test void US07_rejectsNegatedActionEvenWhenModelChoosesPlan() {
        var ai = mock(RagAi.class);
        when(ai.route(anyString(), anyList(), any(), any())).thenReturn(json.createObjectNode()
            .put("action","PLAN").put("question","Cơm có bao nhiêu kcal?").put("days",1)
            .put("startDate","").putNull("targetKcal"));
        var resolver = new ChatIntentResolver(ai);
        var decision = resolver.resolve("Chào bạn, đừng tạo thực đơn, cơm có bao nhiêu kcal?",
            List.of(), today, Duration.ofSeconds(1));
        assertThat(decision.mealRequest()).isNull();
        assertThat(decision.nutritionQuestion()).isEqualTo("Cơm có bao nhiêu kcal?");
        assertThat(resolver.resolve("Cảm ơn, tạo thực đơn giúp mình", List.of(), today, Duration.ofSeconds(1))
            .mealRequest()).isNotNull();
    }

    @Test void mixedRequestKeepsTheQuestionAndDefaultsTheWeeklyDate() throws Exception {
        var result = ChatIntentResolver.parse(json.readTree("""
            {"action":"PLAN","question":"Bánh phở bao nhiêu kcal?","days":7,"startDate":"","targetKcal":null}
            """), today);
        assertThat(result.nutritionQuestion()).isEqualTo("Bánh phở bao nhiêu kcal?");
        assertThat(result.mealRequest().dayCount()).isEqualTo(7);
        assertThat(result.mealRequest().startDate()).isEqualTo(today);
    }

    @Test void restrictionKeepsTheNutritionQuestionButBlocksThePlan() throws Exception {
        var result = ChatIntentResolver.parse(json.readTree("""
            {"action":"RESTRICTED","question":"Mè là dị nguyên không?","days":7,"startDate":"","targetKcal":null}
            """), today);
        assertThat(result.nutritionQuestion()).isEqualTo("Mè là dị nguyên không?");
        assertThat(result.mealRequest()).isNull();
        assertThat(result.notice()).isEqualTo(ChatIntentResolver.Notice.RESTRICTED);
    }

    @Test void unsupportedDurationOrPastDateNeedsClarification() throws Exception {
        var result = ChatIntentResolver.parse(json.readTree("""
            {"action":"PLAN","question":"","days":2,"startDate":"2026-12-05","targetKcal":null}
            """), today);
        assertThat(result.mealRequest()).isNull();
        assertThat(result.notice()).isEqualTo(ChatIntentResolver.Notice.SCHEDULE);
    }

    @Test void malformedDecisionFailsClosed() {
        assertThatThrownBy(() -> ChatIntentResolver.parse(json.readTree("""
            {"action":"PLAN","question":"","days":"7","startDate":"","targetKcal":null}
            """), today)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void socialRoutesDiscardQuestionsAndNeverCreatePlans() throws Exception {
        for (String action : new String[]{"GREETING", "THANKS"}) {
            var result = ChatIntentResolver.parse(json.readTree("""
                {"action":"%s","question":"Dữ liệu thừa","days":7,"startDate":"","targetKcal":1800,
                 "searchQueries":["unexpected query"]}
                """.formatted(action)), today);
            assertThat(result.notice().name()).isEqualTo(action);
            assertThat(result.nutritionQuestion()).isEmpty();
            assertThat(result.searchQueries()).isEmpty();
            assertThat(result.mealRequest()).isNull();
        }
    }

    @Test void medicalRouteKeepsGeneralQuestionButNeverCreatesPlan() throws Exception {
        var result = ChatIntentResolver.parse(json.readTree("""
            {"action":"MEDICAL","question":"Bánh phở bao nhiêu kcal?","days":7,"startDate":"","targetKcal":1800}
            """), today);
        assertThat(result.notice().name()).isEqualTo("MEDICAL");
        assertThat(result.nutritionQuestion()).isEqualTo("Bánh phở bao nhiêu kcal?");
        assertThat(result.mealRequest()).isNull();
    }

    @Test void keepsAtMostThreeUsableSearchQueries() throws Exception {
        var result = ChatIntentResolver.parse(json.readTree("""
            {"action":"NONE","question":"Mè là dị nguyên không?","days":1,"startDate":"","targetKcal":null,
             "searchQueries":[" Is sesame a major food allergen? ",null," ",17,
                              "FDA major food allergens sesame","dị nguyên thực phẩm mè","thừa"]}
            """), today);
        assertThat(result.searchQueries()).containsExactly("Is sesame a major food allergen?",
            "FDA major food allergens sesame", "dị nguyên thực phẩm mè");
    }
}
