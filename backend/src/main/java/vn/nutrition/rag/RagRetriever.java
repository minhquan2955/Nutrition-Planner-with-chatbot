package vn.nutrition.rag;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Component
class RagRetriever {
    enum Mode { VECTOR, LEXICAL, HYBRID }

    record Chunk(UUID id, String content, double score) {}

    private static final String VECTOR_RANKS = """
        SELECT id, score, rank FROM settings s
        CROSS JOIN LATERAL json_array_elements_text(s.vectors) AS q(vector)
        CROSS JOIN LATERAL (
            SELECT id, score, row_number() OVER (ORDER BY score DESC, id) AS rank
            FROM (
                SELECT c.id, 1-(c.embedding OPERATOR(public.<=>) CAST(q.vector AS public.vector)) AS score
                FROM rag_chunks c JOIN rag_documents d ON d.id=c.document_id
                WHERE d.status='ACTIVE' AND c.embedding_model=s.model AND c.embedding_dimensions=1536
                ORDER BY score DESC, c.id LIMIT 10
            ) candidates WHERE score >= s.minimum_similarity
        ) ranked
        """;

    private static final String LEXICAL_RANKS = """
        SELECT id, NULL::double precision AS score, rank FROM settings s
        CROSS JOIN LATERAL unnest(s.keywords, s.codes) AS q(terms, code)
        CROSS JOIN LATERAL (
            SELECT c.id, row_number() OVER (ORDER BY ts_rank_cd(c.search_vector, term_query) DESC, c.id) AS rank
            FROM rag_chunks c JOIN rag_documents d ON d.id=c.document_id
            CROSS JOIN LATERAL (SELECT to_tsquery('pg_catalog.simple', q.terms) AS term_query) query
            WHERE d.status='ACTIVE' AND c.embedding_model=s.model AND c.embedding_dimensions=1536
              AND c.search_vector @@ term_query
              AND CASE WHEN q.code <> '' THEN c.search_vector @@ plainto_tsquery('pg_catalog.simple', q.code)
                  ELSE (SELECT count(*) FROM unnest(string_to_array(q.terms, '|')) AS t(term)
                        WHERE c.search_vector @@ plainto_tsquery('pg_catalog.simple', t.term)) >= 2
                  END
            ORDER BY rank LIMIT (SELECT lexical_top_k FROM settings)
        ) ranked
        """;

    private final JdbcTemplate db;
    private final Mode mode;
    private final double minimumSimilarity;
    private final int lexicalTopK;
    private final int rrfK;

    RagRetriever(JdbcTemplate db,
                 @Value("${app.rag-hybrid-enabled:false}") boolean enabled,
                 @Value("${app.rag-minimum-similarity:0.30}") double minimumSimilarity,
                 @Value("${app.rag-lexical-top-k:10}") int lexicalTopK,
                 @Value("${app.rag-rrf-k:60}") int rrfK) {
        if (!Double.isFinite(minimumSimilarity) || minimumSimilarity < 0 || minimumSimilarity > 1
            || lexicalTopK < 1 || lexicalTopK > 100 || rrfK < 1 || rrfK > 1000) {
            throw new IllegalArgumentException("Invalid RAG retrieval configuration");
        }
        this.db = db;
        this.mode = enabled ? Mode.HYBRID : Mode.VECTOR;
        this.minimumSimilarity = minimumSimilarity;
        this.lexicalTopK = lexicalTopK;
        this.rrfK = rrfK;
    }

    List<Chunk> search(String model, List<String> queries, List<float[]> embeddings) {
        return search(mode, model, queries, embeddings);
    }

    List<Chunk> search(Mode strategy, String model, List<String> queries, List<float[]> embeddings) {
        String vectors = embeddings.stream().map(RagAi::vector).collect(Collectors.joining(",", "[", "]"));
        var lexical = strategy == Mode.VECTOR ? List.<LexicalQueryBuilder.Query>of() : queries.stream()
            .map(LexicalQueryBuilder::build)
            .filter(q -> !q.code().isEmpty() || q.terms().size() >= 2)
            .distinct().toList();
        String ranks = switch (strategy) {
            case VECTOR -> VECTOR_RANKS;
            case LEXICAL -> LEXICAL_RANKS;
            case HYBRID -> VECTOR_RANKS + " UNION ALL " + LEXICAL_RANKS;
        };
        String sql = """
            WITH settings AS (
                SELECT ?::json AS vectors, ?::text AS model, ?::double precision AS minimum_similarity,
                       ?::integer AS lexical_top_k, ?::integer AS rrf_k, ?::text[] AS keywords, ?::text[] AS codes,
                       ?::text AS original_code
            ), ranked AS (
            """ + ranks + """
            ), fused AS (
                SELECT id, sum(1.0 / ((SELECT rrf_k FROM settings) + rank)) AS fusion, max(score) AS cosine
                FROM ranked GROUP BY id
            )
            SELECT c.id, c.content, similarity.score
            FROM fused f JOIN rag_chunks c ON c.id=f.id
            CROSS JOIN settings s
            CROSS JOIN LATERAL (
                SELECT coalesce(f.cosine, (
                    SELECT max(1-(c.embedding OPERATOR(public.<=>) CAST(q.vector AS public.vector)))
                    FROM json_array_elements_text(s.vectors) AS q(vector)
                )) AS score
            ) similarity
            WHERE s.original_code = '' OR c.search_vector @@ plainto_tsquery('pg_catalog.simple', s.original_code)
            ORDER BY f.fusion DESC, similarity.score DESC NULLS LAST, c.id LIMIT 50
            """;
        var ranked = db.query(connection -> {
            var statement = connection.prepareStatement(sql);
            statement.setString(1, vectors);
            statement.setString(2, model);
            statement.setDouble(3, minimumSimilarity);
            statement.setInt(4, lexicalTopK);
            statement.setInt(5, strategy == Mode.VECTOR ? 60 : rrfK);
            statement.setArray(6, connection.createArrayOf("text",
                lexical.stream().map(q -> String.join("|", q.terms())).toArray(String[]::new)));
            statement.setArray(7, connection.createArrayOf("text",
                lexical.stream().map(LexicalQueryBuilder.Query::code).toArray(String[]::new)));
            statement.setString(8, strategy == Mode.HYBRID && !queries.isEmpty()
                ? LexicalQueryBuilder.singleCode(queries.getFirst()) : "");
            return statement;
        }, (rs, row) -> new Chunk(rs.getObject("id", UUID.class), rs.getString("content"), rs.getDouble("score")));
        // Duplicate pages in overlapping editions should not consume the evidence budget.
        var seen = new java.util.HashSet<String>();
        return ranked.stream().filter(chunk -> seen.add(chunk.content().strip())).limit(5).toList();
    }
}
