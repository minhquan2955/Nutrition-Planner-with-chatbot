#!/usr/bin/env node
/**
 * NutriPlan — 1-command RAG PDF ingestion & activation script.
 * Works identically on machines configured with OpenAI OR Gemini embeddings (.env).
 *
 * Usage (with Docker stack running at http://localhost:3000):
 *   node scripts/ingest-rag-corpus.mjs
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE = process.env.NUTRIPLAN_URL || "http://localhost:3000";

function loadEnv() {
  const envPath = path.join(ROOT, ".env");
  const vars = {};
  if (fs.existsSync(envPath)) {
    for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) vars[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }
  return vars;
}

const env = loadEnv();
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || env.DEMO_ADMIN_EMAIL || "admin@example.test";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || env.DEMO_ADMIN_PASSWORD || "DemoAdmin123!";

// Core 40 high-frequency Vietnamese food pages from Bảng thành phần thực phẩm Việt Nam (2007),
// split into 4 topical 10-page batches (~15-18K tokens each) so Gemini Free Tier 30K TPM never throttles.
const CORPUS = [
  {
    title: "Hướng dẫn Dinh dưỡng Nền tảng (WHO & Viện Dinh dưỡng)",
    publisher: "WHO & Viện Dinh dưỡng Quốc gia",
    version: "2026",
    publicationYear: "2026",
    pageRange: "",
    file: path.join(ROOT, "docs", "fixtures", "huong-dan-dinh-duong-nen-tang-who-vndd.pdf"),
  },
  {
    title: "Bảng thành phần thực phẩm Việt Nam — Nhóm 1: Ngũ cốc & Gạo",
    publisher: "Bộ Y tế – Viện Dinh dưỡng",
    version: "2007-g1",
    publicationYear: "2007",
    pageRange: "14-23",
    file: path.join(ROOT, "docs", "corpus", "bangthanhphanthucphamVN.pdf"),
  },
  {
    title: "Bảng thành phần thực phẩm Việt Nam — Nhóm 2: Bún, Phở, Khoai & Đậu",
    publisher: "Bộ Y tế – Viện Dinh dưỡng",
    version: "2007-g2",
    publicationYear: "2007",
    pageRange: "25,26,33,36,46,52,53,70,73,76",
    file: path.join(ROOT, "docs", "corpus", "bangthanhphanthucphamVN.pdf"),
  },
  {
    title: "Bảng thành phần thực phẩm Việt Nam — Nhóm 3: Hạt, Đậu phụ & Rau củ",
    publisher: "Bộ Y tế – Viện Dinh dưỡng",
    version: "2007-g3",
    publicationYear: "2007",
    pageRange: "81,83,91,98,103,105,107,109,112,117",
    file: path.join(ROOT, "docs", "corpus", "bangthanhphanthucphamVN.pdf"),
  },
  {
    title: "Bảng thành phần thực phẩm Việt Nam — Nhóm 4: Rau phổ biến & Trứng",
    publisher: "Bộ Y tế – Viện Dinh dưỡng",
    version: "2007-g4",
    publicationYear: "2007",
    pageRange: "129,138,141,156,185,188,202,205,225,450",
    file: path.join(ROOT, "docs", "corpus", "bangthanhphanthucphamVN.pdf"),
  },
  {
    title: "FDA Food Allergies: What You Need to Know",
    publisher: "U.S. Food and Drug Administration (FDA)",
    version: "2024",
    publicationYear: "2024",
    pageRange: "1-2",
    file: path.join(ROOT, "docs", "fixtures", "fda-food-allergies-2024.pdf"),
  },
  {
    title: "Bảng Tổng Hợp Dị Ứng Thực Phẩm và Protein Dị Nguyên",
    publisher: "NutriPlan Tổng hợp Tài liệu Y khoa",
    version: "2026",
    publicationYear: "2026",
    pageRange: "",
    file: path.join(ROOT, "docs", "corpus", "Bảng Tổng Hợp Dị Ứng Thực Phẩm, Protein Dị Nguyên và Nguồn Thực Phẩm.pdf"),
  },
];

let cookieJar = "";
let sessionContext = "";

function storeCookies(res) {
  const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (setCookies.length === 0) return;
  const map = new Map();
  for (const part of cookieJar.split(";").map(s => s.trim()).filter(Boolean)) {
    const [k, ...rest] = part.split("=");
    map.set(k, rest.join("="));
  }
  for (const sc of setCookies) {
    const [pair] = sc.split(";");
    const [k, ...rest] = pair.split("=");
    map.set(k.trim(), rest.join("=").trim());
  }
  cookieJar = [...map.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function apiFetch(p, opts = {}) {
  const headers = { ...(opts.headers || {}) };
  if (cookieJar) headers["Cookie"] = cookieJar;
  if (sessionContext) headers["X-Session-Context"] = sessionContext;
  const res = await fetch(`${BASE}/api/v1${p}`, { ...opts, headers });
  storeCookies(res);
  return res;
}

async function csrfHeader() {
  const r = await apiFetch("/auth/csrf");
  if (!r.ok) throw new Error(`CSRF failed: ${r.status}`);
  const data = await r.json();
  return { [data.headerName]: data.token };
}

async function loginAdmin() {
  const csrf = await csrfHeader();
  const r = await apiFetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...csrf },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!r.ok) throw new Error(`Admin login failed (${r.status}): ${await r.text()}`);
  const acc = await r.json();
  sessionContext = acc.sessionContext || "";
  console.log(`Signed in as Admin: ${acc.email}`);
}

async function listDocs() {
  const r = await apiFetch("/admin/rag-documents");
  if (!r.ok) throw new Error(`List docs failed: ${r.status}`);
  return r.json();
}

async function waitReady(docId, title) {
  for (let i = 0; i < 90; i++) {
    const r = await apiFetch(`/admin/rag-documents/${docId}`);
    if (!r.ok) throw new Error(`Poll doc failed: ${r.status}`);
    const doc = await r.json();
    if (doc.status === "READY" || doc.status === "ACTIVE") return doc;
    if (doc.status === "FAILED") {
      throw new Error(`Document "${title}" FAILED: ${doc.errorCode || "unknown"} ${doc.errorMessage || ""}`);
    }
    await new Promise(res => setTimeout(res, 2000));
  }
  throw new Error(`Timed out waiting for "${title}" to finish indexing.`);
}

async function main() {
  await loginAdmin();
  const existing = await listDocs();

  let uploadedCount = 0;
  for (const item of CORPUS) {
    if (!fs.existsSync(item.file)) {
      console.log(`  [SKIP] File not found: ${path.relative(ROOT, item.file)}`);
      continue;
    }
    const alreadyActive = existing.find(
      d => d.status === "ACTIVE" && (d.title === item.title || (d.version === item.version && d.title.includes(item.title.slice(0, 18)))),
    );
    if (alreadyActive) {
      console.log(`  [OK] Already ACTIVE: "${alreadyActive.title}" (${alreadyActive.version}, ${alreadyActive.chunkCount} chunks)`);
      continue;
    }
    if (uploadedCount > 0) {
      console.log("  [WAIT] Cooling down 65s for embedding TPM window...");
      await new Promise(res => setTimeout(res, 65000));
    }
    uploadedCount++;

    console.log(`  [UPLOAD] "${item.title}" (${item.version}, pages=${item.pageRange || "all"})...`);
    const csrf = await csrfHeader();
    const form = new FormData();
    form.append("title", item.title);
    form.append("publisher", item.publisher);
    form.append("version", item.version);
    form.append("publicationYear", item.publicationYear);
    if (item.pageRange) form.append("pages", item.pageRange);
    const buf = fs.readFileSync(item.file);
    form.append("file", new Blob([buf], { type: "application/pdf" }), path.basename(item.file));

    const up = await apiFetch("/admin/rag-documents", {
      method: "POST",
      headers: { ...csrf },
      body: form,
    });
    if (!up.ok) {
      console.error(`  [ERROR] Upload failed (${up.status}): ${await up.text()}`);
      continue;
    }
    const created = await up.json();
    console.log(`  [INDEXING] id=${created.id} — waiting for pgvector embeddings...`);
    const ready = await waitReady(created.id, item.title);
    console.log(`  [READY] ${ready.chunkCount} chunks indexed. Activating...`);

    const csrf2 = await csrfHeader();
    const act = await apiFetch(`/admin/rag-documents/${created.id}/activate`, {
      method: "POST",
      headers: { ...csrf2 },
    });
    if (!act.ok) {
      console.error(`  [ERROR] Activate failed (${act.status}): ${await act.text()}`);
      continue;
    }
    console.log(`  [ACTIVE] "${item.title}" is now LIVE for Greenie!`);
  }

  const finalDocs = await listDocs();
  console.log("\n=== Active RAG Documents ===");
  for (const d of finalDocs.filter(x => x.status === "ACTIVE")) {
    console.log(`  - ${d.title} (v${d.version}) · ${d.chunkCount} chunks`);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
