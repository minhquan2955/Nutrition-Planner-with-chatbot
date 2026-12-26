package vn.nutrition.rag;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class PersonalChatTest {
    private final LocalDate today = LocalDate.of(2026, 12, 31);

    @ParameterizedTest
    @CsvSource({
        "Hôm nay mình đã uống bao nhiêu nước?, WATER, 0",
        "hom qua toi uong duoc bn ml nuoc, WATER, -1",
        "Thực đơn ngày mai có gì?, MENU, 1",
        "Menu ngày kia, MENU, 2",
        "Thực đơn ngày hôm nay, MENU, 0",
        "Hôm kia mình đã ăn gì?, INTAKE, -2",
        "TDEE của mình là bao nhiêu?, PROFILE, 0",
        "Chỉ số hôm qua, METRICS, -1",
        "Phân tích các chỉ số trong hồ sơ của tôi, PROFILE, 0",
        "Tư vấn thực đơn mới cho tôi, ADVICE, 0"
    })
    void readOnly(String message, String topic, int offset) {
        var ai = mock(RagAi.class);
        var result = new ChatIntentResolver(ai).resolve(message, List.of(), today, Duration.ofSeconds(1));
        assertThat(result.lookup()).isEqualTo(new PersonalChat.Lookup(PersonalChat.Topic.valueOf(topic), today.plusDays(offset)));
        assertThat(result.mealRequest()).isNull();
        verifyNoInteractions(ai);
    }

    @Test void diaryPeriodAndTargetAreExplicit() {
        var week = PersonalChat.recognize("phan tich cac chi so toi da nhap tuan nay", "", today);
        assertThat(week.days()).isEqualTo(4);
        assertThat(week.date()).isEqualTo(LocalDate.of(2026, 12, 28));
        var previous = PersonalChat.recognize("con tuan truoc", week.context(), today);
        assertThat(previous.date()).isEqualTo(LocalDate.of(2026, 12, 21));
        assertThat(previous.days()).isEqualTo(7);
        var weight = new MetricAnalysis.Point(PersonalChat.Topic.WEIGHT, today, java.math.BigDecimal.valueOf(69));
        assertThat(MetricAnalysis.summarize(List.of(weight), 7, java.math.BigDecimal.valueOf(70)))
            .contains("thấp hơn 1 kg", "Chưa đủ hai lần").doesNotContain("Trung bình");
        var earlier = new MetricAnalysis.Point(PersonalChat.Topic.WEIGHT, today.minusDays(3), java.math.BigDecimal.valueOf(73));
        assertThat(MetricAnalysis.summarize(List.of(earlier, weight), 7, java.math.BigDecimal.valueOf(70)))
            .contains("Giảm 4 kg", "thu hẹp 2 kg");
        assertThat(PersonalChat.recognize("phan tich cac chi so ma toi da nhap trong 14 ngay qua", "", today).days())
            .isEqualTo(14);
        assertThat(PersonalChat.recognize("phan tich can nang 29 ngay qua", "", today)).isNull();
        assertThat(PersonalChat.recognize("can nang the nao la tot", "", today)).isNull();
    }

    @Test void explicitTomorrowOverridesIncorrectModelDateOnlyForCreation() {
        var ai = mock(RagAi.class);
        when(ai.route(anyString(), anyList(), any(), any())).thenReturn(new com.fasterxml.jackson.databind.ObjectMapper()
            .createObjectNode().put("action", "PLAN").put("question", "").put("days", 1)
            .put("startDate", today.toString()).putNull("targetKcal"));
        var decision = new ChatIntentResolver(ai).resolve("Lên menu mai giúp mình", List.of(), today, Duration.ofSeconds(1));
        assertThat(decision.mealRequest().startDate()).isEqualTo(today.plusDays(1));
    }

    @Test void followUpUsesAbsoluteDateAndNewDateOverridesIt() {
        var previous = "MENU:2026-12-30";
        assertThat(PersonalChat.recognize("con bua toi", previous, today).date()).isEqualTo(today.minusDays(1));
        assertThat(PersonalChat.recognize("con mai", previous, today).date()).isEqualTo(today.plusDays(1));
        for (String key : List.of("tao menu mai", "nen uong bao nhieu nuoc", "menu hom nay va mai", "bmi la gi"))
            assertThat(PersonalChat.recognize(key, previous, today)).isNull();
    }
}
