package vn.nutrition.mealplan;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.messages.SystemMessage;
import org.springframework.ai.chat.messages.Message;
import org.springframework.ai.chat.messages.UserMessage;
import org.springframework.ai.chat.prompt.Prompt;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.ai.openai.OpenAiChatOptions;
import org.springframework.ai.openai.api.OpenAiApi;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.retry.support.RetryTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import vn.nutrition.common.OpenAiEndpoint;

import java.math.BigDecimal;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

@Component
class OpenAiMealPlanner {
    private static final Logger LOG = LoggerFactory.getLogger(OpenAiMealPlanner.class);
    static final String PROMPT_VERSION = "meal-day-v2";
    static final String WEEK_PROMPT_VERSION = "meal-week-v3";
    private static final String SYSTEM_PROMPT = """
        Đề xuất thực đơn tham khảo một ngày bằng tiếng Việt từ dữ liệu JSON được cung cấp.
        Mỗi ngày có đúng ba bữa BREAKFAST, LUNCH, DINNER. Bữa sáng có đúng 2 món.
        Bữa trưa và tối ưu tiên 3 món, chỉ dùng 4 món khi cần để cân đối bữa hoặc sát
        targetKcal hơn. Trong tổng số món của mỗi bữa trưa và tối, có đúng một món
        tráng miệng (dessert=true), xếp cuối bữa. Chọn các món khác nhau trong từng bữa
        từ danh mục, dùng nguyên recipeId. Mỗi món từ 0,25 đến 3 khẩu phần, tối đa ba
        chữ số thập phân. Điều chỉnh khẩu phần để tổng kcal gần targetKcal.
        goal là mục tiêu dinh dưỡng: MAINTAIN (duy trì), LOSE (giảm cân), GAIN (tăng cân),
        MUSCLE (tăng cơ). Giải thích cách bố trí bữa, tối đa 280 ký tự, không ghi số kcal,
        không đưa lời khuyên y khoa, không tuyên bố phù hợp với dị ứng hay ngân sách.
        """;
    private static final String MEALS_PROPERTY = """
          "meals":{"type":"array","items":{
            "type":"object","additionalProperties":false,"required":["slot","items"],"properties":{
              "slot":{"type":"string","enum":["BREAKFAST","LUNCH","DINNER"]},
              "items":{"type":"array","items":{
                "type":"object","additionalProperties":false,"required":["recipeId","servings"],"properties":{
                  "recipeId":{"type":"string"},"servings":{"type":"number"}
                }
              }}
            }
          }}
        """;
    private static final String SCHEMA = """
        {"type":"object","additionalProperties":false,"required":["explanation","meals"],"properties":{
          "explanation":{"type":"string"},%s
        }}
        """.formatted(MEALS_PROPERTY);
    private static final String WEEK_SCHEMA = """
        {"type":"object","additionalProperties":false,"required":["explanation","days"],"properties":{
          "explanation":{"type":"string"},"days":{"type":"array","items":{
            "type":"object","additionalProperties":false,"required":["meals"],"properties":{%s}
          }}
        }}
        """.formatted(MEALS_PROPERTY);

    record Candidate(UUID recipeId, String name, BigDecimal kcalPerServing, boolean dessert) {}
    record Request(BigDecimal targetKcal, String goal, List<Candidate> recipes, @JsonIgnore int dayCount) {
        Request(BigDecimal targetKcal, String goal, List<Candidate> recipes) {
            this(targetKcal, goal, recipes, 1);
        }
    }
    record Answer(String text, long inputTokens, long outputTokens) {}

    private final ObjectMapper json;
    private final OpenAiEndpoint endpoint;
    private final String modelName;
    private final List<String> modelChain;
    private final OpenAiChatModel model;

    OpenAiMealPlanner(ObjectMapper json, String apiKey, String modelName, RestClient.Builder restClient) {
        this(json, "", apiKey, modelName, "", restClient);
    }

    OpenAiMealPlanner(ObjectMapper json, String baseUrl, String apiKey, String modelName, RestClient.Builder restClient) {
        this(json, baseUrl, apiKey, modelName, "", restClient);
    }

    @Autowired
    OpenAiMealPlanner(ObjectMapper json,
                      @Value("${app.openai-base-url:}") String baseUrl,
                      @Value("${app.openai-api-key}") String apiKey,
                      @Value("${app.openai-model}") String modelName,
                      @Value("${app.openai-fallback-models:}") String fallbackModels,
                      RestClient.Builder restClient) {
        this.json = json;
        this.endpoint = OpenAiEndpoint.of(baseUrl);
        this.modelChain = OpenAiEndpoint.modelChain(modelName, fallbackModels);
        this.modelName = this.modelChain.isEmpty() ? "" : this.modelChain.getFirst();
        if (apiKey.isBlank() || this.modelName.isBlank()) {
            model = null;
            return;
        }
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
        var requestFactory = new JdkClientHttpRequestFactory(http);
        requestFactory.setReadTimeout(Duration.ofSeconds(50));
        var api = endpoint.configure(OpenAiApi.builder().apiKey(apiKey.strip())
            .restClientBuilder(restClient.requestFactory(requestFactory))).build();
        var options = OpenAiChatOptions.builder().model(this.modelName)
            .responseFormat(endpoint.responseFormat(SCHEMA))
            .maxCompletionTokens(2400).build();
        model = OpenAiChatModel.builder().openAiApi(api).defaultOptions(options)
            .retryTemplate(RetryTemplate.builder().maxAttempts(1).build()).build();
    }

    String modelName() {
        return model == null ? "" : modelName;
    }

    Answer generate(Request input) {
        String payload;
        try {
            payload = json.writeValueAsString(input);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize meal suggestion input", e);
        }
        var messages = List.<Message>of(new SystemMessage(input.dayCount() == 7
            ? SYSTEM_PROMPT.replace("một ngày", "bảy ngày liên tiếp") +
                """
                Trả đúng bảy ngày, áp dụng targetKcal riêng cho từng ngày.
                Luân phiên các món giữa các ngày. Tập hợp recipeId của cả ba bữa phải khác nhau
                giữa mọi cặp ngày. Có thể lặp một số món, nhưng đổi khẩu phần hoặc chuyển món
                sang bữa khác không tạo thành một tổ hợp mới.
                """
            : SYSTEM_PROMPT), new UserMessage(payload));
        boolean week = input.dayCount() == 7;
        for (int i = 0; i < modelChain.size(); i++) {
            String candidateModel = modelChain.get(i);
            var prompt = (!week && i == 0)
                ? new Prompt(messages)
                : new Prompt(messages, OpenAiChatOptions.builder().model(candidateModel)
                    .responseFormat(endpoint.responseFormat(week ? WEEK_SCHEMA : SCHEMA))
                    .maxCompletionTokens(week ? 10_000 : 2400).build());
            try {
                var response = model.call(prompt);
                var result = response.getResult();
                var usage = response.getMetadata().getUsage();
                var inputTokens = usage == null ? null : usage.getPromptTokens();
                var outputTokens = usage == null ? null : usage.getCompletionTokens();
                return new Answer(result == null ? null : result.getOutput().getText(),
                    inputTokens == null ? 0 : inputTokens, outputTokens == null ? 0 : outputTokens);
            } catch (RuntimeException e) {
                if (i + 1 < modelChain.size() && OpenAiEndpoint.isFallbackEligible(e)) {
                    LOG.warn("Meal planner model {} unavailable or rate-limited, falling back to {}",
                        candidateModel, modelChain.get(i + 1));
                    continue;
                }
                throw e;
            }
        }
        throw new IllegalStateException("No AI model configured for meal planner");
    }
}
