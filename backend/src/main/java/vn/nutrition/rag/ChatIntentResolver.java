package vn.nutrition.rag;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;
import vn.nutrition.mealplan.MealPlans;

import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Component
class ChatIntentResolver {
    enum Notice {
        CLARIFY, SCHEDULE, RESTRICTED, MEDICAL,
        GREETING, WELCOME_BACK, THANKS, GOODBYE, CHECK_IN, GOOD_MOOD, LOW_MOOD, CHAT,
        INTRO, HELP, TRACKING, ACK, DECLINE, REPHRASE, OFF_TOPIC
    }
    record Decision(String nutritionQuestion, MealPlans.StartRequest mealRequest, Notice notice, List<String> searchQueries,
                    PersonalChat.Lookup lookup) {
        Decision(String question, MealPlans.StartRequest plan, Notice notice, List<String> queries) {
            this(question, plan, notice, queries, null);
        }
    }

    private final RagAi ai;

    ChatIntentResolver(RagAi ai) {
        this.ai = ai;
    }

    private static final Pattern NEGATED_PLAN = Pattern.compile(
        "\\b(?:dung|khoi|chua muon|khong(?: can| muon| phai)?|chua can) (?:ban )?(?:(?:tao|lap|len|lam|goi y) (?:cho (?:minh|toi) )?)?(?:thuc don|menu)\\b");

    Decision resolve(String message, List<RagAi.RecentTurn> history, LocalDate today, Duration timeout) {
        String key = normalize(message);
        String previous = history.isEmpty() ? "" : history.getLast().outcome();
        Notice local = smallTalk(key);
        if (local == Notice.GREETING && !history.isEmpty()) return notice(Notice.WELCOME_BACK);
        if (local != null) return notice(local);
        if (key.matches("(?:ok+|oke+|okay|duoc|dong y|vang|co|uh|um|u|yes)(?: ban)?(?: nhe| nha| a)?")
                && !"MEAL_TARGET_MISMATCH".equals(previous)) {
            return notice(switch (previous) {
                case "RESTRICTED", "MEDICAL" -> Notice.RESTRICTED;
                case "CLARIFY" -> Notice.CLARIFY;
                case "SCHEDULE" -> Notice.SCHEDULE;
                default -> Notice.ACK;
            });
        }
        var lookup = PersonalChat.recognize(key, previous, today);
        if (lookup != null) return new Decision("", null, null, List.of(), lookup);
        var route = ai.route(message, history, today, timeout);
        // Only override a model date for an unambiguous, single-date creation request.
        if (route instanceof com.fasterxml.jackson.databind.node.ObjectNode object
                && "PLAN".equals(route.path("action").asText())
                && key.matches("(?:tao|lap|len|lam) (?:thuc don|menu) (?:tu )?(?:ngay )?(?:hom nay|mai|kia)(?: giup (?:minh|toi))?")) {
            int offset = key.contains("mai") ? 1 : key.contains("kia") ? 2 : 0;
            route = object.deepCopy().put("startDate", today.plusDays(offset).toString());
        }
        Decision result = parse(route, today);
        if (result.mealRequest() != null && NEGATED_PLAN.matcher(key).find()) {
            return result.nutritionQuestion().isEmpty() ? notice(Notice.DECLINE)
                : new Decision(result.nutritionQuestion(), null, null, result.searchQueries());
        }
        return result;
    }

    private static Decision notice(Notice notice) {
        return new Decision("", null, notice, List.of());
    }

    private static String normalize(String message) {
        String lower = Normalizer.normalize(message.toLowerCase(Locale.ROOT), Normalizer.Form.NFC);
        // Preserve distinctions lost when folding Vietnamese accents (chào/cháo, đừng/dùng).
        return Normalizer.normalize(lower.replaceAll("(?U)\\bdùng\\b", "use").replaceAll("(?U)\\bcháo\\b", "porridge"), Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "").replace('đ', 'd')
            .replaceAll("[^\\p{L}\\p{N}]+", " ").strip();
    }

    // Only whole utterances qualify. A greeting must never swallow a question or an action.
    private static Notice smallTalk(String key) {
        if (key.length() > 120) return null;
        String text = key.replaceFirst(" (?:nhe|nha|nhe ban|a|nha ban|nhe a|nhe ah)$", "");
        String greeting = "(?:xin chao|chao|hi+|hello+|helo+|alo+(?: alo+)?|hey+|yo|chao buoi (?:sang|trua|chieu|toi))";
        if (text.matches(greeting + "(?: (?:ban|bot|greenie|nutriplan|nutriplan ai|chatbot|ad|cau|em|anh|chi|tro ly))?(?: oi)?"
                + "|(?:ban|bot|greenie|nutriplan|ad|cau) oi+|greenie|(?:ban )?co (?:o )?day (?:khong|ko|k)|minh hoi ti"))
            return Notice.GREETING;
        text = text.replaceFirst("^" + greeting + " ", "");
        if (text.matches("(?:ok |minh |toi )?(?:cam on|camon|thanks?|thank you|tks|thank u)(?: ban| bot| cau| greenie| nutriplan)?(?: rat)?(?: nhieu| lam)?"))
            return Notice.THANKS;
        if (text.matches("(?:tam biet|bye+|bai bai|hen gap lai|chuc ngu ngon|ngu ngon)(?: ban| bot| nha)?"))
            return Notice.GOODBYE;
        if (text.matches("(?:(?:hom nay|dao nay) )?(?:ban |cau |bot )?(?:co )?khoe (?:khong|ko|k|hong|khum)|how are you"))
            return Notice.CHECK_IN;
        if (text.matches("(?:hom nay )?(?:minh|toi|to) (?:van |cung |rat )?(?:khoe|on|vui|tot)(?: lam| roi)?"))
            return Notice.GOOD_MOOD;
        if (text.matches("(?:hom nay )?(?:minh|toi|to) (?:hoi |rat )?(?:buon|chan|khong on|stress)(?: qua| lam)?"))
            return Notice.LOW_MOOD;
        if (text.matches("(?:(?:minh|toi) muon )?(?:noi chuyen|tam su|tro chuyen)(?: voi (?:minh|toi|ban))?(?: di| duoc khong)?"))
            return Notice.CHAT;
        if (text.matches("(?:ban|cau|bot|greenie|nutriplan) (?:la ai|la gi|ten (?:la )?gi)|gioi thieu (?:di|ban than)|who are you"))
            return Notice.INTRO;
        if (text.matches("help|tro giup|huong dan su dung|(?:ban|bot|greenie|nutriplan) (?:co the )?(?:lam|giup|ho tro)(?: minh| toi)? (?:duoc )?(?:nhung )?gi(?: duoc)?")
                || text.matches("ban (?:co the )?(?:lap|tao|len) (?:thuc don|menu) (?:duoc )?(?:khong|ko|k)"))
            return Notice.HELP;
        if (text.matches("(?:thoi|khong|ko|k|khong can|bo qua|thoi khong can)(?: dau| nua| ban)?"))
            return Notice.DECLINE;
        if (text.matches("(?:ban )?(?:hieu sai(?: y minh)?|tra loi sai|sai)(?: roi)?|(?:khong phai|khong dung) y (?:minh|toi)(?: roi)?"))
            return Notice.REPHRASE;
        return null;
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
            case "WATER", "WEIGHT", "SLEEP", "STEPS", "ENERGY", "METRICS", "PROFILE", "MENU", "SUGGESTION", "INTAKE", "ADVICE" -> {
                try {
                    String raw = node.path("startDate").textValue();
                    var date = raw.isBlank() ? today : LocalDate.parse(raw);
                    var topic = PersonalChat.Topic.valueOf(node.path("action").textValue());
                    int days = node.path("days").intValue();
                    if (days < 1 || days > (topic.diary() ? 28 : 1)) yield notice(Notice.CLARIFY);
                    if (raw.isBlank()) date = today.minusDays(days - 1);
                    if (date.getYear() < 1 || date.getYear() > 9999 || date.plusDays(days - 1).getYear() > 9999)
                        yield notice(Notice.CLARIFY);
                    yield new Decision(question, null, null, queries, new PersonalChat.Lookup(topic, date, days));
                } catch (DateTimeParseException invalid) {
                    yield notice(Notice.CLARIFY);
                }
            }
            case "NONE" -> new Decision(question, null, question.isEmpty() ? Notice.CLARIFY : null, queries);
            case "CLARIFY" -> new Decision(question, null, Notice.CLARIFY, queries);
            case "SCHEDULE" -> new Decision(question, null, Notice.SCHEDULE, queries);
            case "RESTRICTED" -> new Decision(question, null, Notice.RESTRICTED, queries);
            case "MEDICAL" -> new Decision(question, null, Notice.MEDICAL, queries);
            case "GREETING", "THANKS", "GOODBYE", "CHECK_IN", "GOOD_MOOD", "LOW_MOOD", "CHAT", "INTRO", "HELP", "TRACKING",
                 "ACK", "DECLINE", "REPHRASE", "OFF_TOPIC" -> notice(Notice.valueOf(node.path("action").textValue()));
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
