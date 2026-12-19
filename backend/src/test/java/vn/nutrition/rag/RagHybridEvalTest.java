package vn.nutrition.rag;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@EnabledIfEnvironmentVariable(named = "RAG_RUN_EVAL", matches = "true")
@SpringBootTest(properties = {
    "spring.datasource.url=jdbc:postgresql://localhost:${TEST_DB_PORT:5433}/nutrition?currentSchema=rag_hybrid_eval",
    "spring.flyway.schemas=rag_hybrid_eval", "app.demo-enabled=false", "app.rag-storage=target/rag-hybrid-eval-storage"
})
class RagHybridEvalTest {
    private static final Path TARGET = Path.of("target");
    private static final Duration TIMEOUT = Duration.ofSeconds(55);
    private static final int LIVE_CASES_PER_GROUP = 3;

    record Fixture(List<Passage> chunks, List<Question> cases) {}
    record Passage(String id, String source, int page, String content) {}
    record Question(String id, String group, String question, List<String> queries, String evidence, String expected) {}
    record Measurement(String id, String group, String expectedEvidence, String mode, List<String> ranking,
                       int rank, double medianMs, List<Double> samplesMs) {}
    record Live(String id, String group, String mode, String expected, String expectedEvidence,
                List<String> citations, String answer, boolean passedCheck, long inputTokens,
                long outputTokens, double elapsedMs, String error) {}

    @Autowired JdbcTemplate db;
    @Autowired ObjectMapper json;
    @Autowired RagAi ai;
    @Autowired RagRetriever retriever;

    @Test @Transactional
    void compareRetrievers() throws Exception {
        String prefix = "legacy".equals(System.getenv("RAG_EVAL_CORPUS")) ? "rag-hybrid-legacy" : "rag-hybrid";
        byte[] input = Files.readAllBytes(TARGET.resolve(prefix + "-fixture.json"));
        var fixture = json.readValue(input, Fixture.class);
        var texts = new ArrayList<>(fixture.chunks().stream().map(Passage::content).toList());
        fixture.cases().forEach(q -> texts.addAll(q.queries()));
        var model = ai.embeddingModel();
        var cacheKey = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(input));
        var cache = TARGET.resolve("rag-hybrid-embeddings-" + model.replaceAll("[^a-zA-Z0-9_-]", "_")
            + "-" + cacheKey + ".json");
        if (!Files.exists(cache)) {
            var generated = new ArrayList<float[]>();
            for (int start = 0; start < texts.size(); start += 32) {
                generated.addAll(ai.embed(texts.subList(start, Math.min(start + 32, texts.size())), TIMEOUT));
            }
            json.writeValue(cache.toFile(), generated);
        }
        var embeddings = List.of(json.readValue(cache.toFile(), float[][].class));
        var ids = seed(fixture, embeddings, model);
        var measurements = new ArrayList<Measurement>();
        var live = new ArrayList<Live>();
        var perGroup = new LinkedHashMap<String, Integer>();
        var modes = RagRetriever.Mode.values();
        int offset = fixture.chunks().size();
        int caseIndex = 0;
        boolean liveEnabled = "true".equals(System.getenv("RAG_EVAL_LIVE"));
        var resultFile = TARGET.resolve(prefix + "-retrieval-results.json").toFile();
        var liveFile = TARGET.resolve(prefix + "-answer-results.json").toFile();
        for (Question q : fixture.cases()) {
            var vectors = embeddings.subList(offset, offset + q.queries().size());
            offset += q.queries().size();
            for (int i = 0; i < modes.length; i++) {
                var mode = modes[(i + caseIndex) % modes.length];
                retriever.search(mode, model, q.queries(), vectors);
                var samples = new ArrayList<Double>();
                List<RagRetriever.Chunk> results = List.of();
                for (int repeat = 0; repeat < 5; repeat++) {
                    long start = System.nanoTime();
                    results = retriever.search(mode, model, q.queries(), vectors);
                    samples.add(msSince(start));
                }
                var ranked = results.stream().map(chunk -> ids.get(chunk.id())).toList();
                measurements.add(new Measurement(q.id(), q.group(), q.evidence(), mode.name(),
                    ranked, ranked.indexOf(q.evidence()) + 1, samples.stream().sorted().toList().get(2), samples));
            }
            caseIndex++;
        }
        json.writerWithDefaultPrettyPrinter().writeValue(resultFile, measurements);
        if (!liveEnabled) return;
        offset = fixture.chunks().size();
        for (Question q : fixture.cases()) {
            var vectors = embeddings.subList(offset, offset + q.queries().size());
            offset += q.queries().size();
            if (perGroup.merge(q.group(), 1, Integer::sum) > LIVE_CASES_PER_GROUP) continue;
            for (var mode : List.of(RagRetriever.Mode.VECTOR, RagRetriever.Mode.HYBRID)) {
                live.add(answer(q, mode, retriever.search(mode, model, q.queries(), vectors), ids));
                json.writerWithDefaultPrettyPrinter().writeValue(liveFile, live);
            }
        }
    }

    private Map<UUID, String> seed(Fixture fixture, List<float[]> embeddings, String model) {
        var documents = new LinkedHashMap<String, UUID>();
        var ids = new LinkedHashMap<UUID, String>();
        for (int index = 0; index < fixture.chunks().size(); index++) {
            var chunk = fixture.chunks().get(index);
            UUID document = documents.computeIfAbsent(chunk.source(), source ->
                db.queryForObject("""
                    INSERT INTO rag_documents(title,publisher,version,checksum,file_path,status)
                    VALUES (?, 'Hybrid eval fixture', 'eval-v1', ?, 'eval-only', 'ACTIVE') RETURNING id
                    """, UUID.class, source, "0".repeat(64)));
            UUID id = UUID.nameUUIDFromBytes(chunk.id().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            db.update("""
                INSERT INTO rag_chunks(id,document_id,chunk_index,content,page_start,page_end,embedding,embedding_model)
                VALUES (?,?,?,?,?,?,?::public.vector,?)
                """, id, document, index, chunk.content(), chunk.page(), chunk.page(),
                RagAi.vector(embeddings.get(index)), model);
            ids.put(id, chunk.id());
        }
        return ids;
    }

    private Live answer(Question q, RagRetriever.Mode mode, List<RagRetriever.Chunk> chunks, Map<UUID, String> ids) {
        long start = System.nanoTime();
        if (chunks.isEmpty()) {
            return new Live(q.id(), q.group(), mode.name(), q.expected(), q.evidence(), List.of(),
                null, q.evidence() == null, 0, 0, msSince(start), null);
        }
        try {
            var context = chunks.stream().map(c -> new RagAi.Context(c.id(), c.content())).toList();
            var history = q.group().equals("follow-up") ? q.queries().subList(1, q.queries().size()) : List.<String>of();
            var result = ai.answer(q.question(), history, context, TIMEOUT);
            var available = chunks.stream().map(RagRetriever.Chunk::id).toList();
            boolean supported = result.supported() && result.content() != null && !result.content().isBlank()
                && result.citationIds() != null && !result.citationIds().isEmpty()
                && available.containsAll(result.citationIds());
            var cited = supported ? result.citationIds().stream().map(ids::get).distinct().toList() : List.<String>of();
            boolean correct = q.evidence() == null ? !supported : supported && cited.contains(q.evidence())
                && expectedText(q.expected(), result.content());
            return new Live(q.id(), q.group(), mode.name(), q.expected(), q.evidence(), cited,
                supported ? result.content() : null, correct, result.inputTokens() == null ? 0 : result.inputTokens(),
                result.outputTokens() == null ? 0 : result.outputTokens(), msSince(start), null);
        } catch (RuntimeException error) {
            return new Live(q.id(), q.group(), mode.name(), q.expected(), q.evidence(), List.of(),
                null, false, 0, 0, msSince(start), error.getClass().getSimpleName());
        }
    }

    private static boolean expectedText(String expected, String answer) {
        String normalized = answer.toLowerCase(Locale.ROOT).replace(',', '.').replaceAll("\\s+", " ");
        for (String candidate : expected.split("\\|")) {
            if (Pattern.compile("(?<![\\d.])" + Pattern.quote(candidate) + "(?![\\p{L}\\d])")
                .matcher(normalized).find()) return true;
        }
        return false;
    }

    private static double msSince(long start) {
        return (System.nanoTime() - start) / 1_000_000d;
    }
}
