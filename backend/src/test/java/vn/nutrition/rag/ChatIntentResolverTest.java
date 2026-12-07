package vn.nutrition.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ChatIntentResolverTest {
    private final ObjectMapper json = new ObjectMapper();
    private final LocalDate today = LocalDate.of(2026, 12, 6);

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
