package vn.nutrition.common;

import org.springframework.ai.model.ModelOptionsUtils;
import org.springframework.ai.openai.api.OpenAiApi;
import org.springframework.ai.openai.api.ResponseFormat;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public record OpenAiEndpoint(String baseUrl, boolean gemini, boolean customVersionedPath) {
    public static final String DEFAULT_BASE_URL = "https://api.openai.com";

    public static OpenAiEndpoint of(String rawBaseUrl) {
        String normalized = rawBaseUrl == null ? "" : rawBaseUrl.strip().replaceAll("/+$", "");
        if (normalized.isEmpty()) {
            normalized = DEFAULT_BASE_URL;
        }
        URI uri = URI.create(normalized);
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if ((!scheme.equals("http") && !scheme.equals("https")) || uri.getHost() == null) {
            throw new IllegalArgumentException("Invalid OPENAI_BASE_URL");
        }
        String host = uri.getHost().toLowerCase(Locale.ROOT);
        String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase(Locale.ROOT);
        boolean gemini = host.equals("generativelanguage.googleapis.com")
            || host.endsWith(".googleapis.com")
            || path.endsWith("/v1beta/openai")
            || path.endsWith("/endpoints/openapi");
        boolean customVersionedPath = gemini || path.endsWith("/v1");
        return new OpenAiEndpoint(normalized, gemini, customVersionedPath);
    }

    public OpenAiApi.Builder configure(OpenAiApi.Builder builder) {
        builder.baseUrl(baseUrl);
        if (customVersionedPath) {
            builder.completionsPath("/chat/completions")
                .embeddingsPath("/embeddings");
        }
        return builder;
    }

    public ResponseFormat responseFormat(String schema) {
        if (!gemini) {
            return new ResponseFormat(ResponseFormat.Type.JSON_SCHEMA, schema);
        }
        Map<String, Object> adapted = adaptGeminiSchema(ModelOptionsUtils.jsonToMap(schema));
        return ResponseFormat.builder()
            .type(ResponseFormat.Type.JSON_SCHEMA)
            .jsonSchema(ResponseFormat.JsonSchema.builder()
                .name("custom_schema")
                .schema(adapted)
                .strict(null)
                .build())
            .build();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> adaptGeminiSchema(Map<String, Object> node) {
        var result = new LinkedHashMap<String, Object>();
        for (var entry : node.entrySet()) {
            String key = entry.getKey();
            Object value = entry.getValue();
            if ("additionalProperties".equals(key)) {
                continue;
            }
            if ("type".equals(key) && value instanceof List<?> types) {
                var nonNull = types.stream().filter(t -> !"null".equals(t)).toList();
                if (types.contains("null") && nonNull.size() == 1 && nonNull.getFirst() instanceof String primary) {
                    result.put("type", primary);
                    result.put("nullable", true);
                    continue;
                }
            }
            if (value instanceof Map<?, ?> childMap) {
                result.put(key, adaptGeminiSchema((Map<String, Object>) childMap));
            } else if (value instanceof List<?> list) {
                var adaptedList = new ArrayList<>(list.size());
                for (Object item : list) {
                    adaptedList.add(item instanceof Map<?, ?> itemMap
                        ? adaptGeminiSchema((Map<String, Object>) itemMap) : item);
                }
                result.put(key, adaptedList);
            } else {
                result.put(key, value);
            }
        }
        return result;
    }
}
