package vn.nutrition.rag;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;
import vn.nutrition.mealplan.MealPlans;

import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;

@Component
class ChatIntentResolver {
    enum Notice { CLARIFY, SCHEDULE, RESTRICTED, GREETING, THANKS, MEDICAL }
    record Decision(String nutritionQuestion, MealPlans.StartRequest mealRequest, Notice notice, List<String> searchQueries) {}

    private final RagAi ai;

    ChatIntentResolver(RagAi ai) {
        this.ai = ai;
    }

    Decision resolve(String message, List<String> recentUserMessages, LocalDate today, Duration timeout) {
        return parse(ai.route(message, recentUserMessages, today, timeout), today);
    }

    static Decision parse(JsonNode node, LocalDate today) {
        if (node == null || !node.isObject() || node.size() != (node.has("searchQueries") ? 6 : 5) ||
            !node.path("action").isTextual() ||
            !node.path("question").isTextual() || node.path("question").textValue().length() > 4000 ||
            !node.path("days").isIntegralNumber() || !node.path("days").canConvertToInt() ||
            !node.path("startDate").isTextual() || !(node.path("targetKcal").isNull() || node.path("targetKcal").isNumber())) {
            throw new IllegalArgumentException("Invalid chat intent");
        }
        String question = node.path("question").textValue().strip();
        var queries = question.isEmpty() ? List.<String>of() : searchQueries(node.path("searchQueries"));
        return switch (node.path("action").textValue()) {
            case "NONE" -> new Decision(question, null, question.isEmpty() ? Notice.CLARIFY : null, queries);
            case "CLARIFY" -> new Decision(question, null, Notice.CLARIFY, queries);
            case "SCHEDULE" -> new Decision(question, null, Notice.SCHEDULE, queries);
            case "RESTRICTED" -> new Decision(question, null, Notice.RESTRICTED, queries);
            case "MEDICAL" -> new Decision(question, null, Notice.MEDICAL, queries);
            case "GREETING", "THANKS" -> new Decision("", null, Notice.valueOf(node.path("action").textValue()), List.of());
            case "PLAN" -> plan(node, question, today, queries);
            default -> throw new IllegalArgumentException("Invalid chat action");
        };
    }

    private static List<String> searchQueries(JsonNode node) {
        if (!node.isArray()) return List.of();
        var queries = new ArrayList<String>(3);
        for (var value : node) {
            if (value.isTextual() && !value.textValue().isBlank() && value.textValue().length() <= 1000) {
                queries.add(value.textValue().strip());
                if (queries.size() == 3) break;
            }
        }
        return List.copyOf(queries);
    }

    private static Decision plan(JsonNode node, String question, LocalDate today, List<String> queries) {
        int days = node.path("days").intValue();
        String rawDate = node.path("startDate").textValue();
        try {
            var date = rawDate.isEmpty() ? today : LocalDate.parse(rawDate);
            if ((days != 1 && days != 7) || date.isBefore(today) || date.getYear() > 9999) {
                return new Decision(question, null, Notice.SCHEDULE, queries);
            }
            var target = node.path("targetKcal");
            return new Decision(question, new MealPlans.StartRequest(date, days,
                target.isNumber() ? target.decimalValue() : null), null, queries);
        } catch (DateTimeParseException e) {
            return new Decision(question, null, Notice.SCHEDULE, queries);
        }
    }
}
