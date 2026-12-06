# Nutrition answers and meal plans in Chatbot

## Goal and scope

Vietnamese-speaking NutriPlan users can ask a nutrition question, request a meal plan, or do both in one chat message. A nutrition answer cites the PDF pages that support it. A meal plan contains breakfast, lunch, and dinner for one day or seven consecutive days, with portions and calorie estimates based on the saved nutrition profile and recipe catalog. [Glossary](../../../GLOSSARY.md)

The planner supports adults with a saved calorie target. A request without a duration uses one day. A seven-day request starts today unless the user supplies a clear future date. Resolve relative dates in the application's existing Vietnam time zone. Ask about ambiguous dates or durations outside the supported range. If a user requests a different daily target, explain the saved target and ask whether to proceed with it. Meals may repeat across days.

The meal planner does not verify allergies, food exclusions, or budget. If a user expects a plan to respect one of those constraints, pause the meal-plan action and explain the limitation. Apply a restriction from an earlier message when the current message continues the same request. A generic “go ahead” keeps the restriction in effect. Start a general plan only after the user explicitly accepts one. This context stays within the conversation and does not update the saved profile. A separate nutrition question can still receive a cited answer.

## Approaches considered

| Decision | Alternatives | Selected |
| --- | --- | --- |
| Coordinate chat and planning | The frontend calls both existing APIs, or the backend coordinates the work and persists its outcome with the chat turn. | Backend coordination. A conversation can recover the same job after a reload or network retry. |
| Generate seven days | Generate each day in its own model request and assemble the results, or request the whole week in one response per attempt. | Generate all seven days together in one job. Validate the week as a whole and save it in one transaction. A failed attempt regenerates the week. |

## Request flow

```mermaid
flowchart TD
    A[Authenticated chat message] --> B[Resolve intent and relevant chat context]
    B --> C[Nutrition question]
    B --> D[Meal-plan request]
    B --> E[Clarifying question when needed]
    C --> F[Retrieve approved PDF passages]
    F --> G[Generate and validate cited answer]
    D --> H[Check restrictions, date, duration and profile]
    H --> I[Create meal-plan job or report existing job]
    G --> J[Save chat turn and available results]
    I --> J
    E --> J
    J --> K[Render answer and follow job status]
    I --> L[Generate, validate and save the plan]
    L --> K
```

1. Use the authenticated account and verify conversation ownership before routing. Interpret the message as a nutrition question, a meal-plan request, both, or a request needing clarification. Use structured model output for interpretation and validate it on the server. Only an unambiguous request may create a job. If intent parsing fails, return a recoverable error without creating a job. Model output cannot supply an authenticated identity, profile ID, calorie target, or database command.
2. For nutrition questions, reuse Phase 3 retrieval over active, reviewed PDF passages. Keep page boundaries, existing embedding compatibility checks, and source access rules. Ask the model to answer in Vietnamese from the retrieved passages and validate citation IDs against the passages for that turn. Unknown IDs or insufficient evidence produce the existing insufficient-evidence response. Page attribution and actual support for the claim are separate evaluation checks. PDF text is evidence for the answer and cannot initiate a meal-plan action. [Phase 3 design](2026-11-25-phase-3-rag-design.md)
3. For a meal-plan request, the server validates the date, duration and restriction decision, then uses the meal-plan service to check profile eligibility and create a job. A mixed request records both outcomes. Missing evidence or a recoverable RAG failure leaves a valid meal-plan request actionable. Missing profile data, an unsupported restriction, or a busy planner leaves a valid nutrition answer actionable. Return the cited answer once ready without waiting for plan generation.
4. Save the chat turn, its citations and any newly created job and job reference in one database transaction. Perform model calls outside that transaction. Use the existing conversation lease to guard the commit and the existing per-user lock and uniqueness rule to enforce one active job per user. A request that encounters an active job reports its status as an earlier job. It does not claim the active job was created for the new request or queue a second job.
5. The UI polls the owned job by its stable ID and renders its result by plan ID. Reopening a conversation resolves the same references. Display dates and daily estimated calories beside the target, with an expandable view for the seven days. Keep source links on the nutrition answer and use the existing authenticated PDF endpoint.

### Requests, retries and recovery

Use the existing `(conversationId, requestId)` idempotency rule. Submitting the same ID and content returns the saved turn and its original job reference. Submitting changed content with the same ID returns a conflict. Require a stable request ID before committing a job from chat, including requests classified as mixed. A transaction that fails before commit leaves neither a saved turn nor a newly created job.

Distinguish queued, running, succeeded, failed and timed out. After automatic attempts are exhausted, offer an explicit **Try again** action for a failed or timed-out job. Give that action a fresh request ID so double delivery of the same retry creates at most one new job. Recheck eligibility and active-job status. The proposed retry default is to preserve the requested duration and date while reusing the current eligible profile. If the original date has passed, ask the user to select a new start date before retrying. Keep any nutrition answer and citations from the original turn visible.

## Meal-plan generation and data

- Record the validated start date, duration and immutable profile and calculation snapshot references when the job is created. Use those snapshots and one catalog read for a generation attempt. Pass the model the daily target, goal, recipe IDs, recipe names and kcal per serving. Avoid sending raw profile measurements or conversation history to the planner.
- For a seven-day job, require one structured response with seven ordered day entries. The server assigns consecutive calendar dates from the validated start date. Reuse the existing meal rules for each day, including one breakfast, lunch and dinner, allowed item counts, known recipe IDs, unique recipes within each meal and valid serving quantities. A recipe can appear in different meals or on different days.
- Calculate each item's kcal from the catalog and portion multiplier and sum it for each day. As in the current planner, proximity to the target is a generation objective. Show the actual estimated total and measure the daily deviation during evaluation. A valid week has exactly seven complete days. Reject an invalid response as a unit, using the existing job retry pattern. Save the plan, all days, meals, item snapshots and the success state in one transaction. An expired job cannot publish a plan.
- Add a Flyway migration for a constrained job duration of `1` or `7`, with existing jobs defaulting to `1`. Replace the current unique constraint on `meal_plan_days.meal_plan_id` with uniqueness on `(meal_plan_id, date)`. Persist a chat turn's created or reported job reference with account ownership enforced when writing and reading. Existing conversations and plans remain readable.
- Keep the existing **Thực đơn** create action on its one-day default. Extend plan reads with ordered `days[]` and keep existing single-day fields for single-day callers. Update the frontend's latest-plan view to render a weekly response if that is the latest plan. Chat and the existing meal-plan UI can share the date, meal and calorie display.

## Acceptance criteria

| Scenario | Expected result |
| --- | --- |
| Ask about calories per 100 g of bánh phở | An invalid citation ID or a model response reporting insufficient evidence yields the insufficient-evidence response. In real-model evaluation, check that the page cited by a Vietnamese answer supports the food identity, value and unit. |
| Ask for the same fact and a seven-day plan | One turn shows the cited answer and the job status. The plan later shows seven full dates, 21 meal slots and separate daily totals. The job continues if the question lacks evidence. |
| Ask for an allergy-aware, exclusion-aware or budget-constrained plan | Chat explains the limitation and starts no job. A vague continuation keeps the restriction. Explicit acceptance of a general plan allows a job. |
| No eligible saved target | Chat links the user to the profile flow. Any separately answerable nutrition question still gets its answer. |
| Retry a network request or submit concurrently | One job reference per original request. A new request arriving during an active job shows that earlier job and creates no additional job. A changed payload with the original ID is rejected. |
| Weekly output has a missing day, duplicate meal slot, invalid portion or unknown recipe | The attempt is rejected and no partial plan becomes visible. A terminal failure can be retried explicitly without losing the cited answer. |
| Reopen chat after generating another plan or editing the profile | The original turn still resolves its own saved plan and daily totals. Other accounts cannot read its job, plan, conversation or source files. |
| View older one-day plans | Existing records, their dates and totals are preserved, and the one-day create flow continues working. |

Run backend integration tests against PostgreSQL and end-to-end tests with mocked AI for the behaviors above. Separately run a Vietnamese question set with the configured model covering numeric facts, source units, follow-up questions, mixed requests and questions with insufficient evidence. Assess whether each cited page supports the associated claim during evaluation. Runtime validation checks citation IDs and the model's evidence decision. Record routing correctness, answer support, rate of valid seven-day outputs, daily calorie deviation, job duration and token usage. Retain the Phase 3 p95 target of under five seconds for nutrition-only answers and measure seven-day jobs separately. This design adds no weekly quality or latency thresholds before baseline measurement. Use those results to tune routing prompts, retrieval thresholds and the weekly job timeout. These measurements are part of acceptance and are pending implementation.

The implementation can choose the exact class layout, response field names and UI presentation within these behaviors. Use the existing Spring Boot services, PostgreSQL and pgvector, and the current Next.js application.
