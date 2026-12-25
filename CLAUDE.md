# CLAUDE.md — Hướng dẫn nhanh cho Claude / AI trong repo NutriPlan

Đọc kỹ **[AGENTS.md](AGENTS.md)** và **[docs/expansion/SYSTEM_OVERVIEW.md](docs/expansion/SYSTEM_OVERVIEW.md)** trước khi sửa bất kỳ tệp nào.

## Tóm tắt nhanh
- **Kiến trúc:** Next.js 16 + React 19 + TS (`frontend/`) · Spring Boot 3.5 + Java 21 + JDBC (`backend/`) · PostgreSQL 17 + `pgvector` · Nginx (`infra/nginx.conf`, cổng `3000`).
- **Phân nhánh:** `main` là bản báo cáo TTCS gốc ổn định; `v2` là nhánh mở rộng sản phẩm hoàn chỉnh.
- **Cấu hình AI (`.env` cục bộ, không commit):**
  - OpenAI mặc định: để trống `OPENAI_BASE_URL` và `OPENAI_FALLBACK_MODELS`, dùng `OPENAI_MODEL=gpt-4o-mini`, `OPENAI_EMBEDDING_MODEL=text-embedding-3-small`.
  - Gemini tương thích OpenAI: đặt `OPENAI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai`, `OPENAI_MODEL=gemini-3.5-flash-lite`, `OPENAI_FALLBACK_MODELS=gemini-3.1-flash-lite,gemini-3.8-flash`, `OPENAI_EMBEDDING_MODEL=gemini-embedding-001`.
- **Docker:** Sau khi chạy `docker compose up -d --build frontend` hoặc `backend`, luôn chạy `docker compose restart gateway` để tránh `502 Bad Gateway`.

## Quy tắc bắt buộc
1. **Không sửa tài liệu gốc** (`docs/PLAN (1).md`, `docs/Danh_sach_30_bang_CSDL.md`, `docs/Ke_hoach_TTCS_6_phase_va_User_Story.md`, `docs/Bao_cao_TTCS_FINAL.docx`) và không sửa migration đã áp dụng (`V1`–`V32`).
2. **Đồng bộ tài liệu sau mỗi lần sửa code:** Khi thêm/sửa chức năng, API, migration hoặc biến `.env`, cập nhật đồng thời `README.md`, `AGENTS.md`, `docs/expansion/SYSTEM_OVERVIEW.md` và `docs/expansion/USER_GUIDE.md` ngay trong cùng commit/PR.
3. **Kiểm thử trước khi bàn giao:** `.\mvnw.cmd verify` (Backend trên PostgreSQL thật), `npm run typecheck && npm run lint && npm run build` (Frontend) và `npx playwright test` khi sửa luồng giao diện.
