"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { Icon, Notice } from "./components";

type Conversation = { id: string; title: string; createdAt: string };
type Source = { id: string; title: string; version: string; pageStart: number; pageEnd: number; quotedText: string; available: boolean };
type Message = { id: string; role: "USER" | "ASSISTANT"; content: string; createdAt: string; sources: Source[] };
type Thread = Conversation & { messages: Message[] };

const conversationsPath = "/conversations";
const threadPath = (id: string) => `${conversationsPath}/${encodeURIComponent(id)}`;
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });

function newRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

export function ChatScreen({ initialDraft = "" }: { initialDraft?: string }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [historyError, setHistoryError] = useState<unknown>(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [thread, setThread] = useState<Thread | null>(null);
  const [draft, setDraft] = useState(initialDraft);
  const [busy, setBusy] = useState<"opening" | "sending" | null>(null);
  const [openError, setOpenError] = useState<unknown>(null);
  const [sendError, setSendError] = useState<unknown>(null);
  const question = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const requestId = useRef<string | null>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [thread]);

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
      requestId.current = null;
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
    requestId.current = null;
    setDraft("");
    setOpenError(null);
    setSendError(null);
    question.current?.focus();
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (busy || historyLoading || !content) return;
    setBusy("sending");
    setSendError(null);
    try {
      requestId.current ??= newRequestId();
      let current = thread;
      if (!current) {
        const created = await api<Conversation>(conversationsPath, "POST", { title: "" });
        current = { ...created, messages: [] };
        setThread(current);
        setConversations(items => [created, ...items]);
      }
      const updated = await api<Thread>(`${threadPath(current.id)}/messages`, "POST", { content, requestId: requestId.current });
      setThread(updated);
      setConversations(items => items.map(item => item.id === updated.id ? { id: updated.id, title: updated.title, createdAt: updated.createdAt } : item));
      setDraft("");
      requestId.current = null;
      question.current?.focus();
    } catch (error) {
      setSendError(error);
    } finally {
      setBusy(null);
    }
  }

  return <div className="rag-layout chat-layout">
      <section className="panel chat-thread" aria-labelledby="chat-thread-title">
        <div className="chat-thread-top">
          <span className="assistant-avatar" aria-hidden="true" />
          <div><h2 id="chat-thread-title">NutriPlan AI</h2><small>{thread?.title ?? "Trợ lý dinh dưỡng"}</small></div>
          <span className="pill">{busy ? "Đang xử lý" : "Sẵn sàng"}</span>
          <button className="secondary" aria-label="Hỏi mới" onClick={startNew} disabled={!!busy}><Icon name="add" /> Hội thoại mới</button>
        </div>
        <div ref={log} className="chat-messages" role="log" aria-label="Tin nhắn" tabIndex={0}>
          {!thread?.messages.length && <div className="chat-empty">
            <span className="icon-well"><Icon name="auto_awesome" /></span>
            <h3>NutriPlan AI có thể giúp gì cho bạn?</h3>
            <p className="muted">Hỏi về thành phần thực phẩm, khẩu phần hoặc dị ứng thực phẩm.</p>
            {!busy && <div className="chat-prompts">
              {["Gợi ý bữa sáng giàu protein", "Một khẩu phần cơm nên dùng bao nhiêu?"].map(prompt =>
                <button key={prompt} className="secondary" type="button" onClick={() => {
                  requestId.current = null;
                  setDraft(prompt);
                  question.current?.focus();
                }}>{prompt}</button>)}
            </div>}
          </div>}
          {thread?.messages.map(message => <article key={message.id} className={message.role === "USER" ? "chat-message chat-user" : "chat-message"}>
            <strong className="chat-role">{message.role === "USER" ? "Bạn" : "Chatbot"}</strong>
            <p className="rag-text">{message.content}</p>
            {message.sources.length > 0 && <ul className="chat-sources" aria-label="Nguồn trích dẫn">
              {message.sources.map(source => <li key={source.id} className="chat-source">
                <strong>{source.title}</strong>
                <small>Phiên bản {source.version} · Trang PDF {source.pageStart}{source.pageEnd > source.pageStart && `–${source.pageEnd}`}</small>
                <blockquote className="rag-text">{source.quotedText}</blockquote>
                {source.available
                  ? <a href={`/api/v1${threadPath(thread.id)}/sources/${encodeURIComponent(source.id)}/file#page=${source.pageStart}`} target="_blank" rel="noreferrer">Mở PDF · trang {source.pageStart} ↗</a>
                  : <p className="muted">PDF không còn mở được.</p>}
              </li>)}
            </ul>}
          </article>)}
        </div>
        {busy && <p className="muted" role="status">{busy === "opening" ? "Đang mở hội thoại…" : "Chatbot đang tìm nguồn và trả lời…"}</p>}
        <Notice error={sendError} />
        <form onSubmit={send} className="chat-form">
          <label htmlFor="chat-question">Câu hỏi</label>
          <textarea ref={question} id="chat-question" rows={2} value={draft} readOnly={!!busy} placeholder="Hỏi NutriPlan AI về dinh dưỡng…"
            required maxLength={4000} onChange={event => {
              requestId.current = null;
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
