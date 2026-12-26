package vn.nutrition.rag;

import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import vn.nutrition.auth.Account;
import vn.nutrition.common.ApiException;
import vn.nutrition.mealplan.MealPlans;
import vn.nutrition.rag.RagRetriever.Chunk;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.SynchronousQueue;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
class ChatConversations {
    private static final Logger LOG = LoggerFactory.getLogger(ChatConversations.class);
    private static final int MAX_QUERY_TOKENS = 8000;
    private static final String NO_EVIDENCE =
        "Chưa đủ căn cứ trong tài liệu hiện có để mình trả lời câu này. Nếu đang hỏi về một món, bạn có thể ghi rõ tên món, cách chế biến và lượng ăn, ví dụ “250 g phở bò có bao nhiêu kcal?”.";
    private static final String PROMPT_VERSION = "rag-answer-v6";
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String RETRY_TEXT = "Thử tạo lại gợi ý thực đơn.";
    private static final Pattern GENERAL_PLAN = Pattern.compile("(?iu)^(?:tôi\\s+)?(?:đồng ý|chấp nhận|hãy tạo|tạo)\\s+(?:gợi ý|thực đơn)\\s+(?:thông thường|chung)(?:[.!]?|\\s+không kiểm tra ràng buộc[.!]?)$");
    private static final Pattern NEW_PLAN = Pattern.compile("(?iu)^yêu cầu mới\\s*:");
    private static final Pattern EMAIL = Pattern.compile(
        "[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}");
    private static final Pattern SECRET = Pattern.compile(
        "(?iu)(?:mật\\s+khẩu|password|api[ _-]?key|khóa\\s+api|access[ _-]?token)\\s*(?:[:=]|là\\b|is\\b)[^\\r\\n]+");
    private static final Pattern API_TOKEN = Pattern.compile("\\b(?:sk-[a-zA-Z0-9_-]{12,}|Bearer\\s+[a-zA-Z0-9._~+/=-]{12,})\\b");

    record Summary(UUID id, String title, OffsetDateTime createdAt) {}
    record Detail(UUID id, String title, OffsetDateTime createdAt, List<Message> messages) {}
    record Message(UUID id, String role, String content, OffsetDateTime createdAt, List<Source> sources,
                   MealAction mealAction, String mealNotice, LocalDate mealReviewDate) {}
    record MealAction(String kind, UUID jobId) {}
    record Source(UUID id, String title, String version, int pageStart, int pageEnd, String quotedText,
                  boolean available) {}
    private record MessageRow(UUID id, String role, String content, OffsetDateTime createdAt,
                              MealAction mealAction, String mealNotice, LocalDate mealReviewDate) {}
    private record StoredRequest(String content, UUID retryOf, UUID reviewOf) {}
    private record Turn(Answer answer, MealPlans.StartRequest mealRequest, String notice, String nutritionReply, String readContext) {
        Turn(Answer answer, MealPlans.StartRequest request, String notice, String reply) {
            this(answer, request, notice, reply, null);
        }
    }
    private record Answer(RagAi.Result result, List<Chunk> sources) {
        boolean supported() { return !sources.isEmpty(); }
    }

    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final RagAi ai;
    private final ChatIntentResolver intents;
    private final MealPlans plans;
    private final long timeoutMs;
    private final RagRetriever retriever;
    private final CatalogChatAnswers catalogAnswers;
    private final ChatMealChanges mealChanges;
    private final PersonalChat personal;
    private final ThreadPoolExecutor workers = new ThreadPoolExecutor(0, 8, 30, TimeUnit.SECONDS,
        new SynchronousQueue<>(), Thread.ofVirtual().name("rag-chat-", 0).factory());

    ChatConversations(JdbcTemplate db, TransactionTemplate transactions, RagAi ai, ChatIntentResolver intents, MealPlans plans,
                      RagRetriever retriever, CatalogChatAnswers catalogAnswers, ChatMealChanges mealChanges, PersonalChat personal,
                      @Value("${app.rag-chat-timeout-ms:30000}") long timeoutMs) {
        this.db = db;
        this.transactions = transactions;
        this.ai = ai;
        this.intents = intents;
        this.plans = plans;
        if (timeoutMs <= 0 || timeoutMs > 30_000) {
            throw new IllegalArgumentException("Invalid RAG chat configuration");
        }
        this.timeoutMs = timeoutMs;
        this.retriever = retriever;
        this.catalogAnswers = catalogAnswers;
        this.mealChanges = mealChanges;
        this.personal = personal;
    }

    @PreDestroy
    void stop() {
        workers.shutdownNow();
    }

    List<Summary> list(UUID owner) {
        return db.query("""
            SELECT id,title,created_at FROM chat_conversations WHERE user_id=?
            ORDER BY created_at DESC,id
            """, (rs, row) -> summary(rs), owner);
    }

    Summary create(UUID owner, String title) {
        String cleaned = title == null || title.isBlank() ? "Hội thoại mới" : title.strip();
        if (cleaned.length() > 255) throw ApiException.field("title", "Tiêu đề tối đa 255 ký tự.");
        return db.queryForObject("""
            INSERT INTO chat_conversations(user_id,title) VALUES (?,?) RETURNING id,title,created_at
            """, (rs, row) -> summary(rs), owner, cleaned);
    }

    Detail detail(UUID owner, UUID id) {
        Summary conversation = owned(owner, id);
        var messages = db.query("""
            SELECT m.id,m.role,m.content,m.created_at,m.meal_action,m.meal_notice,m.meal_review_date,j.id AS meal_job_id
            FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id
            LEFT JOIN meal_plan_jobs j ON j.id=m.meal_job_id AND j.user_id=c.user_id
            WHERE c.id=? AND c.user_id=? ORDER BY m.turn_index,CASE m.role WHEN 'USER' THEN 0 ELSE 1 END
            """, (rs, row) -> new MessageRow(rs.getObject("id", UUID.class), rs.getString("role"),
            rs.getString("content"), rs.getObject("created_at", OffsetDateTime.class),
            rs.getObject("meal_job_id", UUID.class) == null ? null : new MealAction(rs.getString("meal_action"),
                rs.getObject("meal_job_id", UUID.class)), rs.getString("meal_notice"),
            rs.getObject("meal_review_date", LocalDate.class)), id, owner);
        Map<UUID, List<Source>> sources = db.query("""
            SELECT s.id,s.message_id,d.title,d.version,c.page_start,c.page_end,s.quoted_text_snapshot,
                   d.status='ACTIVE' AS available
            FROM chat_sources s JOIN chat_messages m ON m.id=s.message_id
            JOIN rag_chunks c ON c.id=s.chunk_id JOIN rag_documents d ON d.id=c.document_id
            WHERE m.conversation_id=? ORDER BY m.turn_index,s.citation_index
            """, (rs, row) -> Map.entry(rs.getObject("message_id", UUID.class),
            new Source(rs.getObject("id", UUID.class), rs.getString("title"), rs.getString("version"),
                rs.getInt("page_start"), rs.getInt("page_end"), rs.getString("quoted_text_snapshot"),
                rs.getBoolean("available"))), id)
            .stream().collect(Collectors.groupingBy(Map.Entry::getKey, Collectors.mapping(Map.Entry::getValue, Collectors.toList())));
        return new Detail(conversation.id(), conversation.title(), conversation.createdAt(), messages.stream()
            .map(m -> new Message(m.id(), m.role(), m.content(), m.createdAt(), sources.getOrDefault(m.id(), List.of()),
                m.mealAction(), m.mealNotice(), m.mealReviewDate()))
            .toList());
    }

    String sourceFile(UUID owner, UUID conversationId, UUID sourceId) {
        return db.query("""
            SELECT d.file_path FROM chat_sources s JOIN chat_messages m ON m.id=s.message_id
            JOIN chat_conversations conv ON conv.id=m.conversation_id JOIN rag_chunks c ON c.id=s.chunk_id
            JOIN rag_documents d ON d.id=c.document_id
            WHERE conv.id=? AND conv.user_id=? AND s.id=? AND d.status='ACTIVE'
            """, (rs, row) -> rs.getString("file_path"), conversationId, owner, sourceId).stream().findFirst()
            .orElseThrow(() -> new ApiException(404, "CHAT_SOURCE_NOT_FOUND", "Nguồn PDF hiện không mở được."));
    }

    Detail send(Account account, UUID id, String content, UUID requestId, UUID reviewOf) {
        if (content == null || content.isBlank() || content.length() > 4000) {
            throw ApiException.field("content", "Nhập câu hỏi từ 1 đến 4.000 ký tự.");
        }
        if (reviewOf != null && requestId == null) throw ApiException.field("requestId", "Thiếu mã lượt xác nhận.");
        return process(account, id, content.strip(), requestId, null, reviewOf);
    }

    Detail retry(Account account, UUID id, UUID messageId, UUID requestId) {
        if (messageId == null || requestId == null) throw ApiException.field("requestId", "Thiếu mã tin nhắn hoặc mã yêu cầu.");
        return process(account, id, RETRY_TEXT, requestId, messageId, null);
    }

    private Detail process(Account account, UUID id, String question, UUID requestId, UUID retryOf, UUID reviewOf) {
        long start = System.nanoTime();
        long timeoutNanos = TimeUnit.MILLISECONDS.toNanos(timeoutMs);
        long deadline = start + timeoutNanos;
        OffsetDateTime leaseDeadline = OffsetDateTime.now(ZoneOffset.UTC).plusNanos(timeoutNanos);
        owned(account.id(), id);
        if (alreadySaved(id, requestId, question, retryOf, reviewOf)) return detail(account.id(), id);
        UUID token = UUID.randomUUID();
        boolean acquired = false;
        try {
            acquired = Boolean.TRUE.equals(transactions.execute(status -> {
                limitStatements(deadline);
                return db.update("""
                    UPDATE chat_conversations SET pending_id=?,pending_until=?
                    WHERE id=? AND user_id=? AND (pending_until IS NULL OR pending_until<=clock_timestamp())
                    """, token, leaseDeadline, id, account.id()) == 1;
            }));
            remaining(deadline);
            if (!acquired) {
                if (alreadySaved(id, requestId, question, retryOf, reviewOf)) return detail(account.id(), id);
                throw new ApiException(409, "CHAT_TURN_PENDING", "Hội thoại đang xử lý câu hỏi trước. Vui lòng thử lại.");
            }
            // A previous attempt may have committed between the first check and acquiring the lease.
            if (alreadySaved(id, requestId, question, retryOf, reviewOf)) return detail(account.id(), id);
            var change = retryOf == null ? ChatMealChanges.command(question, reviewOf, LocalDate.now(ZONE)) : null;
            Turn turn = change != null ? null : retryOf == null ? buildTurn(account, id, question, requestId, token, deadline)
                : buildRetry(account.id(), id, retryOf);
            long elapsed = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - start);
            storeTurn(account, id, token, requestId, question, retryOf, change, turn, elapsed, deadline);
            acquired = false;
            LOG.info("RAG turn {} finished in {} ms (cited={})", token, elapsed,
                turn != null && turn.answer() != null && turn.answer().supported());
        } catch (QueryTimeoutException e) {
            throw traced(timeout(), token);
        } catch (ApiException e) {
            throw traced(e, token);
        } finally {
            if (acquired) {
                db.update("UPDATE chat_conversations SET pending_id=NULL,pending_until=NULL WHERE id=? AND pending_id=?",
                    id, token);
            }
        }
        return detail(account.id(), id);
    }

    private boolean alreadySaved(UUID id, UUID requestId, String content, UUID retryOf, UUID reviewOf) {
        if (requestId == null) return false;
        var stored = db.query("""
            SELECT content,retry_of,meal_review_of FROM chat_messages WHERE conversation_id=? AND request_id=?
            """, (rs, row) -> new StoredRequest(rs.getString("content"), rs.getObject("retry_of", UUID.class),
            rs.getObject("meal_review_of", UUID.class)), id, requestId);
        if (stored.isEmpty()) return false;
        if (!stored.getFirst().content().equals(content) || !Objects.equals(stored.getFirst().retryOf(), retryOf)
            || !Objects.equals(stored.getFirst().reviewOf(), reviewOf)) {
            throw new ApiException(409, "CHAT_REQUEST_CHANGED", "Mã lượt gửi đã được dùng cho câu hỏi khác.");
        }
        return true;
    }

    private Turn buildTurn(Account account, UUID id, String question, UUID requestId, UUID traceId, long deadline) {
        String text = sanitize(question, account);
        String catalogReply = catalogAnswers.answer(text, () -> {
            var turns = recentTurns(account, id);
            return turns.isEmpty() ? "" : turns.getLast().message();
        });
        if (catalogReply != null) return new Turn(null, null, null, catalogReply);
        String restriction = pendingRestriction(account, id);
        ChatIntentResolver.Decision decision = text.isBlank()
            ? new ChatIntentResolver.Decision("", null, ChatIntentResolver.Notice.CLARIFY, List.of())
            : awaitWork(() -> {
                var history = new ArrayList<>(recentTurns(account, id));
                if (restriction != null && history.stream().noneMatch(turn -> restriction.equals(turn.message())))
                    history.addFirst(new RagAi.RecentTurn(restriction, "RESTRICTED"));
                return intents.resolve(text, history, LocalDate.now(ZONE), remaining(deadline));
            }, deadline);
        if (restriction != null && decision.mealRequest() != null &&
            !GENERAL_PLAN.matcher(text).matches() && !NEW_PLAN.matcher(text).find()) {
            decision = new ChatIntentResolver.Decision(decision.nutritionQuestion(), null,
                ChatIntentResolver.Notice.RESTRICTED, decision.searchQueries());
        }
        if (decision.mealRequest() != null && requestId == null) {
            throw ApiException.field("requestId", "Cần mã yêu cầu để tạo gợi ý thực đơn.");
        }
        var lookup = decision.lookup();
        String personalReply = lookup == null ? null :
            awaitWork(() -> personal.answer(account, id, lookup, text), deadline);
        Answer answer = null;
        String nutritionError = null;
        if (!decision.nutritionQuestion().isBlank()) {
            boolean mixed = lookup != null || decision.mealRequest() != null || decision.notice() != null;
            try {
                long answerDeadline = mixed ? deadline - TimeUnit.MILLISECONDS.toNanos(Math.min(1500, timeoutMs / 3)) : deadline;
                String questionForAnswer = mixed ? decision.nutritionQuestion() : text;
                String resolved = decision.nutritionQuestion();
                var searchQueries = decision.searchQueries();
                answer = awaitWork(() -> generate(account, id, questionForAnswer, resolved, searchQueries, traceId, answerDeadline), answerDeadline);
            } catch (ApiException e) {
                if (!mixed || e.status < 500) throw e;
                nutritionError = "Chưa thể trả lời câu hỏi dinh dưỡng lúc này. Bạn có thể hỏi lại.";
            }
        }
        return new Turn(answer, decision.mealRequest(), decision.notice() == null ? null : decision.notice().name(),
            personalReply == null ? nutritionError : nutritionError == null ? personalReply : personalReply + "\n\n" + nutritionError,
            lookup == null ? null : lookup.context());
    }

    private String pendingRestriction(Account account, UUID id) {
        return db.queryForList("""
            SELECT u.content FROM chat_messages a JOIN chat_messages u ON u.conversation_id=a.conversation_id
                AND u.turn_index=a.turn_index AND u.role='USER'
            WHERE a.conversation_id=? AND a.role='ASSISTANT' AND a.meal_notice IN ('RESTRICTED', 'MEDICAL')
                AND a.turn_index>COALESCE((SELECT MAX(turn_index) FROM chat_messages
                    WHERE conversation_id=? AND meal_action IS NOT NULL), 0)
            ORDER BY a.turn_index LIMIT 1
            """, String.class, id, id).stream().findFirst().map(value -> sanitize(value, account)).orElse(null);
    }

    private Turn buildRetry(UUID owner, UUID id, UUID messageId) {
        UUID jobId = db.query("""
            SELECT m.meal_job_id FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id
            JOIN meal_plan_jobs j ON j.id=m.meal_job_id AND j.user_id=c.user_id
            WHERE c.id=? AND c.user_id=? AND m.id=? AND m.role='ASSISTANT' AND m.meal_action='CREATED'
            """, (rs, row) -> rs.getObject("meal_job_id", UUID.class), id, owner, messageId).stream().findFirst()
            .orElseThrow(() -> new ApiException(404, "CHAT_MEAL_NOT_FOUND", "Không tìm thấy tác vụ trong hội thoại."));
        var job = plans.job(owner, jobId);
        if (job == null || !("FAILED".equals(job.status()) || "TIMED_OUT".equals(job.status()))) {
            throw new ApiException(409, "CHAT_MEAL_NOT_RETRYABLE", "Chỉ thử lại tác vụ đã lỗi hoặc hết thời gian.");
        }
        if (job.startDate().isBefore(LocalDate.now(ZONE))) return new Turn(null, null, "RETRY_DATE", null);
        return new Turn(null, new MealPlans.StartRequest(job.startDate(), job.dayCount(), null), null, null);
    }

    private <T> T awaitWork(Callable<T> action, long deadline) {
        Future<T> work;
        try {
            work = workers.submit(action);
        } catch (RejectedExecutionException busy) {
            throw new ApiException(503, "CHAT_BUSY", "Chatbot đang bận. Vui lòng thử lại.");
        }
        try {
            return work.get(remaining(deadline).toNanos(), TimeUnit.NANOSECONDS);
        } catch (TimeoutException e) {
            throw timeout();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw timeout();
        } catch (ExecutionException e) {
            if (e.getCause() instanceof RagAi.Timeout) throw timeout();
            if (e.getCause() instanceof ApiException error) throw error;
            throw new ApiException(503, "CHAT_AI_UNAVAILABLE", "Chatbot chưa phản hồi. Vui lòng thử lại.");
        } finally {
            if (!work.isDone()) work.cancel(true);
        }
    }

    private Answer generate(Account account, UUID id, String question, String resolved, List<String> searchQueries,
                            UUID traceId, long deadline) {
        String model = ai.embeddingModel();
        boolean ready = Boolean.TRUE.equals(db.queryForObject("""
            SELECT EXISTS (SELECT 1 FROM rag_chunks c JOIN rag_documents d ON d.id=c.document_id
            WHERE d.status='ACTIVE' AND c.embedding_model=? AND c.embedding_dimensions=1536)
            """, Boolean.class, model));
        if (!ready) return new Answer(null, List.of());
        String text = sanitize(question, account);
        if (text.isBlank()) return new Answer(null, List.of());
        // Keep the user's own wording and supplement it with the resolved follow-up.
        var history = recentTurns(account, id).stream()
            .filter(turn -> "NUTRITION".equals(turn.outcome()) || "INSUFFICIENT_EVIDENCE".equals(turn.outcome()))
            .map(RagAi.RecentTurn::message).toList();
        String query = text;
        var encoding = RagAi.EMBEDDING_TOKENIZER;
        var encoded = encoding.encodeOrdinary(query, MAX_QUERY_TOKENS);
        if (encoded.isTruncated()) query = encoding.decode(encoded.getTokens());
        Map<String, String> queries = new LinkedHashMap<>();
        queries.put(queryKey(text), query);
        if (!history.isEmpty()) {
            String followUp = sanitize(resolved, account);
            if (!followUp.isBlank()) queries.putIfAbsent(queryKey(followUp), followUp);
        }
        for (String candidate : searchQueries) {
            String cleaned = sanitize(candidate, account);
            if (!cleaned.isBlank()) queries.putIfAbsent(queryKey(cleaned), cleaned);
        }
        var searchTexts = List.copyOf(queries.values());
        var vectors = ai.embed(searchTexts, remaining(deadline));
        long retrievalStart = System.nanoTime();
        var chunks = retriever.search(model, searchTexts, vectors);
        LOG.debug("RAG retrieval traceId={} elapsedMs={} queries={} selected={}", traceId,
            TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - retrievalStart), searchTexts.size(), chunks.size());
        if (chunks.isEmpty()) return new Answer(null, List.of());
        var result = ai.answer(text, history, chunks.stream().map(c -> new RagAi.Context(c.id(), c.content())).toList(),
            remaining(deadline));
        if (!result.supported() || result.content() == null || result.content().isBlank()
            || result.citationIds() == null || result.citationIds().isEmpty()) {
            return new Answer(result, List.of());
        }
        Map<UUID, Chunk> retrieved = new LinkedHashMap<>();
        chunks.forEach(chunk -> retrieved.put(chunk.id(), chunk));
        if (!retrieved.keySet().containsAll(result.citationIds())) return new Answer(result, List.of());
        return new Answer(result, result.citationIds().stream().distinct().map(retrieved::get).toList());
    }

    private static String queryKey(String query) {
        return query.toLowerCase(Locale.ROOT).replaceAll("(?U)\\s+", " ").strip();
    }

    private List<RagAi.RecentTurn> recentTurns(Account account, UUID id) {
        return db.query("""
            SELECT u.content, COALESCE(a.read_context, a.meal_notice,
                CASE WHEN a.status='INSUFFICIENT_EVIDENCE' THEN a.status ELSE 'NUTRITION' END) AS outcome
            FROM chat_messages u JOIN chat_messages a
              ON a.conversation_id=u.conversation_id AND a.turn_index=u.turn_index AND a.role='ASSISTANT'
            WHERE u.conversation_id=? AND u.role='USER' AND u.retry_of IS NULL
            ORDER BY u.turn_index DESC LIMIT 3
            """, (rs, row) -> new RagAi.RecentTurn(sanitize(rs.getString("content"), account),
                rs.getString("outcome")), id).reversed();
    }

    private void storeTurn(Account account, UUID id, UUID token, UUID requestId, String question, UUID retryOf,
                           ChatMealChanges.Command change, Turn outcome, long elapsed, long deadline) {
        transactions.executeWithoutResult(status -> {
            limitStatements(deadline);
            int turn = db.query("""
                UPDATE chat_conversations
                SET turn_count = turn_count + 1,
                    title = CASE WHEN turn_count = 0 AND title = 'Hội thoại mới' THEN ? ELSE title END
                WHERE id=? AND pending_id=? AND pending_until>clock_timestamp() RETURNING turn_count
                """, (rs, row) -> rs.getInt(1), deriveTitle(question), id, token).stream().findFirst().orElseThrow(ChatConversations::timeout);
            var calendar = change == null ? null : mealChanges.execute(account.id(), id, change, LocalDate.now(ZONE));
            var review = calendar == null ? null : calendar.review();
            var answer = outcome == null ? null : outcome.answer();
            var result = answer == null ? null : answer.result();
            String notice = outcome == null ? null : outcome.notice();
            MealAction mealAction = null;
            if (outcome != null && outcome.mealRequest() != null) {
                if (outcome.mealRequest().startDate().isBefore(LocalDate.now(ZONE))) {
                    notice = "SCHEDULE";
                } else {
                    var started = plans.startFromChat(account, outcome.mealRequest());
                    notice = started.status().name();
                    if (started.job() != null) mealAction = new MealAction(notice, started.job().jobId());
                }
            }
            String nutrition = calendar != null ? calendar.reply() : answer == null ? outcome.nutritionReply()
                : answer.supported() ? result.content() : NO_EVIDENCE;
            if (answer != null && outcome.readContext() != null)
                nutrition = outcome.nutritionReply() + "\n\n" + nutrition;
            String reply = notice == null ? null : noticeText(notice);
            String content = nutrition == null ? reply : reply == null ? nutrition : nutrition + "\n\n" + reply;
            db.update("""
                INSERT INTO chat_messages(conversation_id,turn_index,role,content,request_id,retry_of,meal_review_of)
                VALUES (?,?,'USER',?,?,?,?)
                """, id, turn, question, requestId, retryOf, change == null ? null : change.reviewOf());
            UUID message = db.queryForObject("""
                INSERT INTO chat_messages(conversation_id,turn_index,role,content,status,model_name,prompt_version,
                                          response_time_ms,input_tokens,output_tokens,trace_id,meal_job_id,meal_action,meal_notice,
                                          meal_review_date,meal_review_saved_id,meal_review_candidate_id,read_context)
                VALUES (?,?,'ASSISTANT',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id
                """, UUID.class, id, turn, content == null ? noticeText("CLARIFY") : content,
                answer != null && !answer.supported() ? "INSUFFICIENT_EVIDENCE" : "COMPLETE", result == null ? null : result.modelName(),
                result == null ? null : PROMPT_VERSION, elapsed, result == null ? null : result.inputTokens(),
                result == null ? null : result.outputTokens(), token, mealAction == null ? null : mealAction.jobId(),
                mealAction == null ? null : mealAction.kind(), notice, review == null ? null : review.date(),
                review == null ? null : review.savedId(), review == null ? null : review.candidateId(),
                "CREATED".equals(notice) ? "SUGGESTION:" + outcome.mealRequest().startDate()
                    : outcome == null ? null : outcome.readContext());
            int index = 0;
            for (Chunk source : answer == null ? List.<Chunk>of() : answer.sources()) {
                db.update("""
                    INSERT INTO chat_sources(chunk_id,message_id,citation_index,relevance_score,quoted_text_snapshot)
                    VALUES (?,?,?,?,?)
                    """, source.id(), message, ++index, source.score(), source.content());
            }
            limitStatements(deadline);
            int completed = db.update("""
                UPDATE chat_conversations SET pending_id=NULL,pending_until=NULL
                WHERE id=? AND pending_id=? AND pending_until>clock_timestamp()
                """, id, token);
            if (completed != 1) throw timeout();
            remaining(deadline);
        });
    }

    private static String noticeText(String notice) {
        return switch (notice) {
            case "GREETING" -> "Chào bạn! Mình là Greenie. Hôm nay bạn muốn mình giúp gì?";
            case "WELCOME_BACK" -> "Mình đây! Bạn muốn tiếp tục chuyện lúc nãy hay hỏi điều gì khác?";
            case "CHECK_IN" -> "Cảm ơn bạn đã hỏi thăm! Mình luôn sẵn sàng trò chuyện. Còn bạn, hôm nay thế nào?";
            case "GOOD_MOOD" -> "Nghe vậy mình cũng vui! Hôm nay bạn có chuyện gì hay muốn kể không?";
            case "LOW_MOOD" -> "Có vẻ hôm nay không dễ dàng với bạn. Nếu muốn, bạn có thể kể mình nghe chuyện gì đã xảy ra.";
            case "CHAT" -> "Được chứ, mình đang nghe đây. Bạn muốn bắt đầu từ chuyện gì?";
            case "INTRO" -> "Mình là Greenie, trợ lý AI về dinh dưỡng. Bạn có thể hỏi mình về món ăn, khẩu phần hoặc nhờ mình lên thực đơn.";
            case "HELP" -> "Mình có thể xem nước đã uống, chỉ số, nhật ký ăn và thực đơn theo ngày, giải thích kiến thức từ tài liệu PDF hoặc tạo thực đơn 1 hay 7 ngày theo hồ sơ. Bạn thử hỏi “250 g phở bò có bao nhiêu đạm?”, “Chất xơ là gì?” hoặc “Lên thực đơn từ ngày mai giúp mình”.";
            case "TRACKING" -> "Vào Tổng quan → Theo dõi sức khỏe, chọn chỉ số và ngày, nhập giá trị rồi bấm Ghi lại. Khi có dữ liệu của hai ngày, bạn sẽ thấy biểu đồ.";
            case "THANKS" -> "Không có gì, rất vui được giúp bạn!";
            case "GOODBYE" -> "Tạm biệt bạn, hẹn gặp lại nhé!";
            case "ACK" -> "Ừ, mình nghe đây. Bạn cứ hỏi tiếp nhé!";
            case "DECLINE" -> "Được nhé, mình sẽ không tạo yêu cầu mới.";
            case "REPHRASE" -> "Xin lỗi vì mình hiểu chưa đúng. Bạn muốn mình sửa phần nào trong câu trả lời vừa rồi?";
            case "OFF_TOPIC" -> "Mình chủ yếu hỗ trợ về dinh dưỡng và cách dùng NutriPlan. Bạn có muốn hỏi về một món ăn hoặc bữa ăn cụ thể không?";
            case "MEDICAL" -> "Với câu hỏi về chế độ ăn điều trị, bạn nên trao đổi với bác sĩ hoặc chuyên gia dinh dưỡng để được tư vấn phù hợp.";
            case "CREATED" -> "Đã gửi yêu cầu tạo gợi ý thực đơn.";
            case "ALREADY_ACTIVE" -> "Yêu cầu trước vẫn đang xử lý. Bạn có thể gửi yêu cầu mới sau khi tác vụ này kết thúc.";
            case "PROFILE_REQUIRED", "METRICS_REQUIRED" -> "Cần có kcal mục tiêu trong hồ sơ dinh dưỡng của người trưởng thành để tạo thực đơn.";
            case "MEAL_TARGET_MISMATCH" -> "NutriPlan dùng kcal mục tiêu đang lưu trong hồ sơ. Bạn có muốn tạo thực đơn theo mục tiêu đó không?";
            case "MEAL_AI_NOT_CONFIGURED" -> "Tính năng tạo gợi ý hiện chưa sẵn sàng.";
            case "RESTRICTED" -> "NutriPlan chưa thể kiểm tra dị ứng, món cần loại trừ, ngân sách hoặc yêu cầu ăn điều trị. Nếu bạn muốn gợi ý thông thường không kiểm tra ràng buộc, hãy xác nhận rõ.";
            case "SCHEDULE" -> "Bạn muốn thực đơn một ngày hay bảy ngày liên tiếp, bắt đầu từ ngày nào?";
            case "RETRY_DATE" -> "Ngày bắt đầu của gợi ý trước đã qua. Hãy gửi yêu cầu với ngày bắt đầu mới.";
            default -> "Bạn muốn hỏi thông tin dinh dưỡng hay tạo gợi ý thực đơn theo hồ sơ?";
        };
    }

    private void limitStatements(long deadline) {
        String budget = Math.max(1, remaining(deadline).toMillis()) + "ms";
        db.queryForObject("SELECT set_config('statement_timeout', ?, true)", String.class, budget);
    }

    private static ApiException traced(ApiException error, UUID traceId) {
        return new ApiException(error.status, error.code, error.getMessage(), error.fieldErrors, traceId);
    }

    private Summary owned(UUID user, UUID id) {
        return db.query("""
            SELECT id,title,created_at FROM chat_conversations WHERE id=? AND user_id=?
            """, (rs, row) -> summary(rs), id, user).stream().findFirst()
            .orElseThrow(() -> new ApiException(404, "CHAT_NOT_FOUND", "Không tìm thấy hội thoại."));
    }

    private static Summary summary(ResultSet rs) throws SQLException {
        return new Summary(rs.getObject("id", UUID.class), rs.getString("title"),
            rs.getObject("created_at", OffsetDateTime.class));
    }

    static String deriveTitle(String question) {
        if (question == null) return "Hội thoại mới";
        String cleaned = question.replaceAll("\\s+", " ").strip();
        String stripped = cleaned.replaceFirst("(?iu)^((xin\\s+)?chào|hi|hello|hey|greenie)(\\s+greenie)?[,!.:\\s-]+", "").strip();
        if (!stripped.isEmpty()) cleaned = stripped;
        if (cleaned.isEmpty()) return "Hội thoại mới";
        cleaned = Character.toUpperCase(cleaned.charAt(0)) + cleaned.substring(1);
        if (cleaned.length() <= 54) return cleaned;
        int cut = cleaned.lastIndexOf(' ', 54);
        return (cut >= 24 ? cleaned.substring(0, cut) : cleaned.substring(0, 54)).strip() + "…";
    }

    static String sanitize(String text, Account account) {
        text = EMAIL.matcher(text).replaceAll("[đã ẩn]");
        text = SECRET.matcher(text).replaceAll("[đã ẩn]");
        text = API_TOKEN.matcher(text).replaceAll("[đã ẩn]");
        text = text.replaceAll("(?i)" + account.id(), "[đã ẩn]");
        text = text.replaceAll("(?i)" + account.sessionContext(), "[đã ẩn]");
        String name = account.displayName();
        if (name != null && !name.isBlank()) {
            text = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}])" + Pattern.quote(name) + "(?![\\p{L}\\p{N}])")
                .matcher(text).replaceAll("[đã ẩn]");
        }
        return text.strip();
    }

    private static Duration remaining(long deadline) {
        long nanos = deadline - System.nanoTime();
        if (nanos <= 0) throw timeout();
        return Duration.ofNanos(nanos);
    }

    private static ApiException timeout() {
        return new ApiException(504, "CHAT_TIMEOUT", "Chatbot đã hết thời gian chờ. Vui lòng thử lại.");
    }
}
