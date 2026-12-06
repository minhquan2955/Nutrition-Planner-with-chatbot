# Nutrition Chat and Meal Plans Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal** — Let users get nutrition answers with PDF citations and request one-day or seven-day meal plans in the same Vietnamese chat conversation.

**Architecture** — Extend the existing meal-plan service to generate and store complete weeks. The chat backend routes nutrition questions to the existing RAG flow and attaches meal-plan jobs to saved turns. The frontend reads results by ID through the existing owner-scoped endpoints.

**Tech stack** — Java 21, Spring Boot, Spring AI, JDBC, PostgreSQL, pgvector, Flyway, Next.js, TypeScript and Playwright.

**Spec** — [Nutrition answers and meal plans in Chatbot](../specs/2026-12-06-chat-nutrition-and-meal-plans-design.md)

## Global constraints

- Support one day or seven consecutive days, with three meal slots per day and repeated recipes allowed across days. Use the saved daily target and the application's Vietnam time zone.
- Keep PDF questions scoped to active, reviewed documents. Runtime validation checks citation IDs and the model's evidence decision. Review actual claim support with the real-model question set.
- Reuse the existing user lock, one-active-job constraint, owner checks, conversation lease and request identity. Preserve existing one-day records and clients.
- The planner cannot verify allergies, food exclusions or budget. The chat action must respect restrictions from the same request until the user explicitly accepts a general plan. Keep application copy in Vietnamese.
- Run targeted Maven tests from `backend` with `./mvnw.cmd '-Dtest=ClassName[,ClassName]' test`. Start PostgreSQL from the repository root with `docker compose up -d db` before integration tests. Make one commit per task when repository write access is available.

## Review focus

- A prior one-day plan and a new weekly plan coexist and remain readable through `/meal-plans/latest` and the plan ID endpoint. Task 1.
- A valid weekly response arriving after its deadline leaves zero plan rows. Task 1.
- “Cứ làm đi” after a peanut-free request keeps the restriction on the same pending chat request. Task 2.
- A RAG timeout in a mixed turn leaves enough time to persist the eligible plan job and the nutrition error. Task 3.
- Repeated explicit retry requests return the same new job, and attempts to retry another account's job return 404. Task 3.

## Task 1 — Extend meal-plan generation and storage

**Files** — Create `backend/src/main/resources/db/migration/V12__multi_day_meal_plans.sql`. Modify `backend/src/main/java/vn/nutrition/mealplan/{MealPlans,MealPlanWorker,MealSuggestion,OpenAiMealPlanner}.java`. Extend `backend/src/test/java/vn/nutrition/mealplan/{MealPlanApiTest,MealSuggestionTest,OpenAiMealPlannerTest}.java`.

**Interface** — Add public `MealPlans.StartRequest(LocalDate startDate, int dayCount, BigDecimal requestedTargetKcal)`, `MealPlans.StartResult(StartStatus status, Job job)` and `MealPlans.start(Account, StartRequest)`. `StartStatus` covers `CREATED`, `ALREADY_ACTIVE`, `PROFILE_REQUIRED`, `METRICS_REQUIRED`, `MEAL_TARGET_MISMATCH` and `MEAL_AI_NOT_CONFIGURED`. Only the first two include a job. The optional requested target is used only for comparison with the saved target. This method joins the caller's transaction. Keep `create(Account)` as the one-day entry point and map its result to the existing HTTP behavior. Add `days` to the read model as ordered `PlanDay(date, targetKcal, totalKcal, meals)` records and keep `date`, `targetKcal`, `totalKcal` and `meals` on one-day responses.

- [ ] Add failing tests `sevenDayOutputRequiresEverySlot`, `weeklyJobPersistsExactlySevenDays`, `legacyPlanAndWeeklyPlanAreReadable`, `lateWeeklyResultDoesNotPersist` and `requestedTargetMustMatchSavedTarget`. Assert seven day rows and 21 unique day/slot pairs, exact catalog-derived totals from a shared recipe fixture, preservation of the legacy one-day fields, zero plan rows for an expired or structurally invalid attempt, and no job for a mismatched target.
- [ ] Run `./mvnw.cmd '-Dtest=MealSuggestionTest,OpenAiMealPlannerTest,MealPlanApiTest' test`. Confirm the added cases fail because the weekly interface or behavior is absent.
- [ ] Migrate jobs to `day_count SMALLINT NOT NULL DEFAULT 1 CHECK (day_count IN (1,7))`. Replace the unique constraint on `meal_plan_days.meal_plan_id` with `(meal_plan_id, date)`. Carry the persisted date, duration and existing snapshot into the claimed job. Return `ALREADY_ACTIVE` when the existing per-user lock finds an active job. Before creating a job, compare any explicit requested target with the current calculation snapshot and return `MEAL_TARGET_MISMATCH` when they differ.
- [ ] Extend `OpenAiMealPlanner.Request` with `dayCount`. Keep the current one-day schema. For weekly attempts, require ordered `days[7]`, each containing `meals[3]`, with one shared explanation. Reuse the same per-day validation for both shapes, assign dates from the saved start date and compute each day's total. Size and test the structured output budget against a maximum-size valid week. Save all rows and mark the job succeeded in the same transaction with the existing deadline guard. Resolve latest and by-ID plans at the header level before loading ordered days.
- [ ] Run the targeted tests again and confirm all pass. Commit as `feat: support seven-day meal plan jobs`.

## Task 2 — Resolve chat intent and restrictions

**Files** — Create `backend/src/main/java/vn/nutrition/rag/ChatIntentResolver.java` and `backend/src/test/java/vn/nutrition/rag/ChatIntentResolverTest.java`. Modify `backend/src/main/java/vn/nutrition/rag/RagAi.java` for the structured model call, plus its existing test for the request and response contract.

**Interface** — Add `ChatIntentResolver.resolve(String message, List<String> recentUserMessages, LocalDate today, Duration timeout)` returning `Decision(String nutritionQuestion, MealPlans.StartRequest mealRequest, Notice notice)`. The optional fields allow nutrition and planning outcomes in the same turn. Define notices for ambiguous intent, ambiguous date or duration, and unsupported restriction. Pass an explicit requested target through for backend comparison. Use a structured output schema and a single parser to check allowed combinations.

- [ ] Add `resolvesMixedRequest`, `defaultsUndatedPlanToToday`, `resolvesExplicitFutureStart`, `asksAboutUnsupportedDuration`, `ambiguousMessageCannotStartPlan`, `carriesConstraintAcrossGenericConsent`, `acceptsExplicitGeneralPlan` and `rejectsMalformedDecision`. Use a fixed `today` and mock the model. Assert exact duration/date, branch presence, and no `mealRequest` for ambiguous or restricted inputs. Assert malformed output fails without a planning action.
- [ ] Run `./mvnw.cmd '-Dtest=ChatIntentResolverTest,RagAiTest' test`. Confirm the new resolver tests fail before implementation.
- [ ] Give the model only the current message and bounded recent user context from the same conversation. Its output identifies the nutrition question and proposed planning action, including restriction or clarification flags. Backend code validates supported dates and durations and creates a `StartRequest` only when the proposal passes. Preserve the restriction across continuations until explicit acceptance of a general plan. Treat malformed output as a recoverable failure. Keep profile data, account IDs and retrieved PDF passages out of routing input.
- [ ] Run the targeted tests again and confirm all pass. Commit as `feat: resolve nutrition and meal plan chat intents`.

## Task 3 — Persist coordinated turns and retries

**Files** — Create `backend/src/main/resources/db/migration/V13__chat_meal_plan_actions.sql`. Modify `backend/src/main/java/vn/nutrition/rag/{ChatConversations,ChatController}.java` and `backend/src/test/java/vn/nutrition/rag/ChatApiTest.java`. Use the `MealPlans.start` contract from Task 1 and the resolver contract from Task 2.

**Interface** — Add optional `mealAction` to assistant messages, with `kind` (`CREATED` or `ALREADY_ACTIVE`) and `jobId`. Add `POST /api/v1/conversations/{id}/meal-retries` with `assistantMessageId` and `requestId`, returning the same conversation detail shape as the message endpoint.

- [ ] Add `mixedTurnPersistsSourcesAndJob`, `mixedTurnKeepsJobWhenRagTimesOut`, `missingProfilePreservesAnswer`, `duplicateSendDoesNotCreateAnotherJob`, `busyJobIsReportedAsEarlier`, `expiredLeaseRollsBackJob`, `retryIsIdempotentAndOwnerScoped` and `reopeningTurnKeepsItsOriginalPlan`. Assert citation IDs, committed turn/job counts, distinct created/reported markers, 404 for cross-account retry, conflict when a request ID changes operation or payload, and the original job ID after newer jobs are created.
- [ ] Run `./mvnw.cmd '-Dtest=ChatApiTest,MealPlanApiTest' test`. Confirm missing coordination and retry behavior fails.
- [ ] Resolve intent outside the write transaction. Run the current RAG flow only for a nutrition question and reserve time before the conversation lease expires to persist a mixed turn even if retrieval or the answer call times out. Persist the assistant text, sources and action reference under the same lease-protected write transaction as `MealPlans.start`. Handle expected ineligibility and `MEAL_TARGET_MISMATCH` as a planning outcome so the nutrition answer commits. A mismatched target prompts the user to accept the saved target. Require a request ID for plan actions. Use owner-scoped joins to read referenced jobs, and do not persist a new job if the lease or transaction fails.
- [ ] Implement retry using the owned original message and its failed or timed-out job. Use a fresh request ID scoped to the new operation and original message, return the saved retry turn on repeat delivery, recheck current eligibility and active jobs, and preserve the original date and duration unless the date has passed. Keep existing RAG-only error handling and PDF source behavior.
- [ ] Run the targeted tests again and confirm all pass. Commit as `feat: coordinate nutrition answers and meal jobs in chat`.

## Task 4 — Show results and verify the integrated flow

**Files** — Modify `frontend/app/chat.tsx`, `frontend/app/meal-plan.tsx` and `frontend/e2e/phase3.spec.ts`. Read `frontend/AGENTS.md` before editing. Share the existing meal presentation where both screens need it. Use `frontend/e2e/phase2.spec.ts` for the one-day regression.

- [ ] Add a Playwright scenario that sends a mixed Vietnamese question, sees a working PDF citation and a running job, then opens the seven days and reloads to verify the same result. Add assertions for the failed job's **Thử lại** action and the existing answer remaining visible. Verify that a weekly latest plan is readable in **Thực đơn** and its existing create action still requests one day. Run the two targeted Playwright files on the local demo with mocked AI and confirm the new cases fail.
- [ ] Render citation and meal actions independently. Poll only nonterminal jobs by their saved IDs. Fetch plans by the success response's `mealPlanId`. Show per-day meal slots, portions, estimates and the saved target. Keep one stable request ID for duplicate retry submissions. Display earlier job status without labeling it as a newly created plan.
- [ ] Run `./mvnw.cmd verify` in `backend`. Run `npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:e2e` in `frontend` with the local demo running. Confirm zero failures before reporting automated completion. Commit as `feat: show cited nutrition answers and meal plans together`.
- [ ] With the configured model and reviewed corpus, evaluate Vietnamese fact, follow-up, mixed and missing-evidence prompts. Check each cited page against the related claim. Report routing accuracy, citation support, weekly valid-output rate, daily kcal deviation, elapsed time and token usage. Measure the existing nutrition-only p95 target separately. If credentials, models or corpus are unavailable, record which measurements remain pending.
