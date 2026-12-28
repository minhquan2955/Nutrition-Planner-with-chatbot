"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError } from "../lib/api";
import { createUuid } from "../lib/uuid";
import { searchKey } from "../lib/vietnamese-search";
import { BotAvatar, Icon, Notice } from "./components";
import { isPending, MealCards, PlanDays, planDays, type ChatMealDecision, type Job, type Plan } from "./meal-plan";
import type { CalendarDay, CalendarPlan } from "./manual-meal-editor";

type Conversation = { id: string; title: string; createdAt: string };
type Source = { title: string };
type MealAction = { kind: "CREATED" | "ALREADY_ACTIVE"; jobId: string };
type Message = { id: string; role: "USER" | "ASSISTANT"; content: string; createdAt: string; sources: Source[];
  catalogSource?: string | null;
  mealAction?: MealAction | null; mealNotice?: string | null; mealReviewDate?: string | null };
type Thread = Conversation & { messages: Message[] };

const conversationsPath = "/conversations";
const confirmOverwrite = "Xác nhận ghi đè";
const keepCurrent = "Giữ thực đơn hiện tại";
const threadPath = (id: string) => `${conversationsPath}/${encodeURIComponent(id)}`;
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

function CatalogSourceNote({ id, source }: { id: string; source: string }) {
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const visible = hovered || expanded;

  return <div className="chat-source-note"
    onPointerEnter={event => { if (event.pointerType === "mouse") setHovered(true); }}
    onPointerLeave={() => setHovered(false)}>
    <button type="button" aria-expanded={visible} aria-controls={id}
      onClick={() => setExpanded(value => !value)}
      onBlur={() => setExpanded(false)}
      onKeyDown={event => {
        if (event.key === "Escape") {
          setHovered(false);
          setExpanded(false);
        }
      }}>Nguồn</button>
    <p id={id} hidden={!visible}>{source}</p>
  </div>;
}

export function ChatScreen({ initialDraft = "", openProfile, openMeals }: {
  initialDraft?: string;
  openProfile?: () => void;
  openMeals?: (date?: string, dayCount?: 1 | 7) => void;
}) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyError, setHistoryError] = useState<unknown>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [thread, setThread] = useState<Thread | null>(null);
  const [draft, setDraft] = useState(initialDraft);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [busy, setBusy] = useState<"opening" | "sending" | null>(null);
  const [openError, setOpenError] = useState<unknown>(null);
  const [sendError, setSendError] = useState<unknown>(null);
  const question = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const request = useRef<{ id: string; content: string; mealReviewMessageId?: string } | null>(null);
  const retryIds = useRef(new Map<string, string>());

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread, pendingQuestion]);

  useEffect(() => {
    let active = true;
    api<Conversation[]>(conversationsPath).then(items => {
      if (active) setConversations(items);
    }).catch(error => {
      if (active) setHistoryError(error);
    }).finally(() => {
      if (active) setHistoryLoading(false);
    });
    return () => { active = false; };
  }, [historyVersion]);

  async function open(id: string) {
    setBusy("opening");
    setOpenError(null);
    try {
      const item = await api<Thread>(threadPath(id));
      setThread(item);
      request.current = null;
      setDraft("");
      setSendError(null);
      question.current?.focus();
    } catch (error) {
      setOpenError(error);
    } finally {
      setBusy(null);
    }
  }

  function startNew() {
    setThread(null);
    request.current = null;
    setDraft("");
    setOpenError(null);
    setSendError(null);
    question.current?.focus();
  }

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage(draft);
  }

  async function sendMessage(submittedDraft: string, reviewOf?: string) {
    const content = submittedDraft.trim();
    if (busy || historyLoading || !content) return;
    const previous = request.current;
    const lastMessage = thread?.messages.at(-1);
    const reviewCommand = [confirmOverwrite, keepCurrent].some(command =>
      searchKey(command) === searchKey(content).replace(/\s+/g, " ").replace(/[.!]+$/, ""));
    const mealReviewMessageId = reviewOf ?? (reviewCommand && lastMessage?.mealReviewDate ? lastMessage.id : undefined);
    const id = previous?.content === content && previous.mealReviewMessageId === mealReviewMessageId ? previous.id : createUuid();
    request.current = { id, content, mealReviewMessageId };
    setPendingQuestion(content);
    setDraft("");
    setBusy("sending");
    setSendError(null);
    try {
      let current = thread;
      if (!current) {
        const created = await api<Conversation>(conversationsPath, "POST", { title: "" });
        current = { ...created, messages: [] };
        setThread(current);
        setConversations(items => [created, ...items]);
      }
      const updated = await api<Thread>(`${threadPath(current.id)}/messages`, "POST", { content, requestId: id, mealReviewMessageId });
      setThread(updated);
      setConversations(items => items.map(item => item.id === updated.id ? { id: updated.id, title: updated.title, createdAt: updated.createdAt } : item));
      request.current = null;
      if (reviewOf) setDraft(draft);
    } catch (error) {
      setDraft(submittedDraft);
      setSendError(error);
    } finally {
      setPendingQuestion(null);
      setBusy(null);
      question.current?.focus();
    }
  }

  async function retryMeal(messageId: string) {
    if (busy || !thread) return;
    const id = retryIds.current.get(messageId) ?? createUuid();
    retryIds.current.set(messageId, id);
    setBusy("sending");
    setSendError(null);
    try {
      setThread(await api<Thread>(`${threadPath(thread.id)}/meal-retries`, "POST", {
        assistantMessageId: messageId, requestId: id,
      }));
      retryIds.current.delete(messageId);
    } catch (error) {
      setSendError(error);
    } finally {
      setBusy(null);
    }
  }

  return <div className="rag-layout chat-layout">
      <section className="panel chat-thread" aria-labelledby="chat-thread-title">
        <div className="chat-thread-top">
          <BotAvatar />
          <div><h2 id="chat-thread-title">Greenie</h2><small>{thread?.title ?? "Trợ lý dinh dưỡng"}</small></div>
          <span className="pill">{busy ? "Đang xử lý" : "Sẵn sàng"}</span>
          <button className="secondary" aria-label="Hỏi mới" onClick={startNew} disabled={!!busy}><Icon name="add" /> Hội thoại mới</button>
        </div>
        <div ref={log} className="chat-messages" role="log" aria-label="Tin nhắn" tabIndex={0}>
          {!thread?.messages.length && !pendingQuestion && <div className="chat-empty">
            <BotAvatar size={64} />
            <h3>Chào bạn, mình là Greenie!</h3>
            <p className="muted">Bạn muốn hỏi về món ăn, tra cứu khẩu phần hay lên thực đơn theo hồ sơ?</p>
            {!busy && <div className="chat-prompts">
              {["Tạo thực đơn bảy ngày cho tôi", "Một khẩu phần cơm nên dùng bao nhiêu?"].map(prompt =>
                <button key={prompt} className="secondary" type="button" onClick={() => {
                  request.current = null;
                  setDraft(prompt);
                  question.current?.focus();
                }}>{prompt}</button>)}
            </div>}
          </div>}
          {thread?.messages.map(message => <article key={message.id} className={message.role === "USER" ? "chat-message chat-user" : "chat-message"}>
            <strong className="chat-role">
              {message.role === "USER" ? "Bạn" : <><BotAvatar size={28} />Greenie</>}
            </strong>
            <p className="rag-text">{message.content}</p>
            {message.catalogSource && <CatalogSourceNote id={`chat-catalog-source-${message.id}`} source={message.catalogSource} />}
            {message.sources.length > 0 && <ul className="chat-sources" aria-label="Nguồn trích dẫn">
              {message.sources.map(source => <li key={source.title} className="chat-source">
                <strong>{source.title}</strong>
              </li>)}
            </ul>}
            {(message.mealNotice === "PROFILE_REQUIRED" || message.mealNotice === "METRICS_REQUIRED") && openProfile &&
              <button className="secondary" onClick={openProfile}>Xem hồ sơ dinh dưỡng</button>}
            {message.id === thread.messages.at(-1)?.id && message.mealNotice === "RESTRICTED" &&
              <button className="secondary" disabled={!!busy} onClick={() => {
                request.current = null;
                setDraft("Tạo gợi ý thông thường");
                question.current?.focus();
              }}>Dùng gợi ý thông thường</button>}
            {message.mealAction && <ChatMeal key={message.mealAction.jobId} action={message.mealAction}
              busy={!!busy} threadVersion={thread.messages.length}
              showDecision={message.id === thread.messages.findLast(item => item.mealAction?.jobId === message.mealAction?.jobId)?.id}
              retry={() => void retryMeal(message.id)} openMeals={openMeals} />}
            {message.id === thread.messages.at(-1)?.id && message.mealReviewDate &&
              <div className="rag-actions">
                <button type="button" className="primary" disabled={!!busy || historyLoading}
                  onClick={() => void sendMessage(confirmOverwrite, message.id)}>{confirmOverwrite}</button>
                <button type="button" className="secondary" disabled={!!busy || historyLoading}
                  onClick={() => void sendMessage(keepCurrent, message.id)}>{keepCurrent}</button>
              </div>}
          </article>)}
          {pendingQuestion && <article className="chat-message chat-user">
            <strong className="chat-role">Bạn</strong>
            <p className="rag-text">{pendingQuestion}</p>
          </article>}
        </div>
        {busy && <p className="muted" role="status">{busy === "opening" ? "Đang mở hội thoại…" : "Greenie đang trả lời…"}</p>}
        <Notice error={sendError} />
        <form onSubmit={send} className="chat-form">
          <label htmlFor="chat-question">Câu hỏi</label>
          <textarea ref={question} id="chat-question" rows={2} value={draft} readOnly={!!busy} placeholder="Hỏi Greenie về dinh dưỡng…"
            onKeyDown={event => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
            required maxLength={4000} onChange={event => {
              request.current = null;
              setDraft(event.target.value);
            }} />
          <button className="primary" disabled={!!busy || historyLoading || !draft.trim()}><Icon name="send" /> {sendError ? "Thử gửi lại" : "Gửi câu hỏi"}</button>
        </form>
      </section>
      <aside className="panel rag-list chat-history" aria-labelledby="chat-history">
          <div className="rag-actions">
            <h2 id="chat-history">Chủ đề gần đây</h2>
          </div>
          {historyLoading && <p className="muted" role="status">Đang tải lịch sử…</p>}
          <Notice error={historyError} />
          {!!historyError && <button className="text-button" disabled={!!busy} onClick={() => {
            setHistoryError(null);
            setHistoryLoading(true);
            setHistoryVersion(version => version + 1);
          }}>Tải lại lịch sử</button>}
          {!historyLoading && !historyError && conversations.length === 0 && <p className="muted">Chưa có hội thoại.</p>}
          <ul className="rag-items">
            {conversations.map(item => <li key={item.id}>
              <button className="rag-item" aria-current={thread?.id === item.id ? "true" : undefined} onClick={() => void open(item.id)} disabled={!!busy}>
                <strong>{item.title}</strong>
                <time dateTime={item.createdAt}>{date.format(new Date(item.createdAt))}</time>
              </button>
            </li>)}
          </ul>
          <Notice error={openError} />
      </aside>
    </div>;
}

function ChatMeal({ action, busy, retry, threadVersion, showDecision, openMeals }: {
  action: MealAction;
  busy: boolean;
  retry: () => void;
  threadVersion: number;
  showDecision: boolean;
  openMeals?: (date?: string, dayCount?: 1 | 7) => void;
}) {
  const [job, setJob] = useState<Job>();
  const [plan, setPlan] = useState<Plan>();
  const [saved, setSaved] = useState<CalendarPlan | null>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [decisionError, setDecisionError] = useState<unknown>(null);
  const [reload, setReload] = useState(0);
  const { jobId } = action;
  const jobPath = `/meal-plan-jobs/${encodeURIComponent(jobId)}`;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const current = await api<Job>(jobPath);
        if (!active) return;
        setJob(current);
        if (isPending(current)) {
          timer = setTimeout(load, 1000);
        } else if (current.mealPlanId) {
          const proposal = await api<Plan>(`/meal-plans/${encodeURIComponent(current.mealPlanId)}`);
          if (!active) return;
          setPlan(proposal);
          if (showDecision && current.chatDecision === "PENDING") {
            const [entry] = await api<CalendarDay[]>(`/meal-plans/calendar?startDate=${current.startDate}&dayCount=1`);
            if (active) setSaved(entry?.saved ?? null);
          }
        }
      } catch (cause) {
        if (active) setError(cause);
      }
    }
    void load();
    return () => { active = false; clearTimeout(timer); };
  }, [jobPath, reload, showDecision, threadVersion]);

  async function decide(accept: boolean) {
    if (busy || saving || saved === undefined) return;
    setSaving(true);
    setDecisionError(null);
    try {
      const chatDecision = await api<ChatMealDecision>(`${jobPath}/chat-decision`, "PUT", {
        accept, expectedSavedId: saved?.id ?? null,
      });
      setJob(current => current && { ...current, chatDecision });
    } catch (cause) {
      setDecisionError(cause);
      if (cause instanceof ApiError && cause.status === 409) {
        setSaved(undefined);
        setReload(value => value + 1);
      }
    } finally {
      setSaving(false);
    }
  }

  return <div className="chat-meal">
    {!error && (!job || isPending(job)) && <p role="status">{job?.status === "RUNNING" ? "Đang tạo gợi ý…" : "Đang chờ tạo gợi ý…"}</p>}
    {!error && job?.status === "SUCCEEDED" && !plan && <p role="status">Đang tải gợi ý…</p>}
    {(job?.status === "FAILED" || job?.status === "TIMED_OUT") && <>
      <p>{job.status === "TIMED_OUT" ? "Hết thời gian tạo gợi ý." : "Không thể tạo gợi ý."}</p>
      {action.kind === "CREATED" && <button className="secondary" disabled={busy} onClick={retry}>Thử lại thực đơn</button>}
    </>}
    <Notice error={error} />
    {!!error && <button className="secondary" onClick={() => { setError(null); setReload(value => value + 1); }}>Tải lại thực đơn</button>}
    {plan && <><p>{plan.explanation}</p><PlanDays plan={plan} /></>}
    {showDecision && plan && job?.chatDecision && <>
      {job.chatDecision === "PENDING" ? <>
        {!error && saved === undefined && <p role="status">Đang kiểm tra lịch thực đơn…</p>}
        {saved && <details>
          <summary>Xem thực đơn đang lưu</summary>
          <MealCards meals={saved.day.meals} compact />
        </details>}
        {saved !== undefined && <p>{saved ? "Chấp nhận sẽ thay thế thực đơn đang lưu cho ngày này." : "Chấp nhận để lưu gợi ý vào lịch thực đơn."}</p>}
        <div className="rag-actions">
          <button type="button" className="primary" disabled={busy || saving || !!error || saved === undefined}
            onClick={() => void decide(true)}>Chấp nhận</button>
          <button type="button" className="secondary" disabled={busy || saving || !!error || saved === undefined}
            onClick={() => void decide(false)}>Từ chối</button>
        </div>
        {saving && <p role="status">Đang lưu lựa chọn…</p>}
      </> : <p role="status">{job.chatDecision === "ACCEPTED" ? "Đã chấp nhận và lưu vào lịch thực đơn." : "Đã từ chối đề xuất."}</p>}
      <Notice error={decisionError} />
    </>}
    {plan && (!job?.chatDecision || job.chatDecision === "ACCEPTED") && (
      <div className="chat-meal-footer">
        {!job?.chatDecision && (
          <small className="muted">
            Ngày trống đã tự động lưu vào lịch; ngày đã có thực đơn cũ được giữ nguyên để bạn so sánh.
          </small>
        )}
        {openMeals && (
          <button
            type="button"
            className="secondary"
            onClick={() => {
              const days = planDays(plan);
              openMeals(days[0]?.date ?? plan.date, days.length === 7 ? 7 : 1);
            }}
          >
            Mở lịch Thực đơn →
          </button>
        )}
      </div>
    )}
  </div>;
}
