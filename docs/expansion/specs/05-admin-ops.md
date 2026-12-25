# Đặc tả Tính năng #05 — Quản trị tối thiểu (Admin Ops)

> **Liên kết:** [ROADMAP.md](../ROADMAP.md)  
> **Migration:** Không cần (dùng trực tiếp các bảng `users`, `sessions`, `food_lookup`, `rag_documents`, `meal_plan_jobs`, `food_diary_entries`).

---

## 1. Mục tiêu & Quy tắc bảo mật
1. **Phân quyền nghiêm ngặt (`ROLE_ADMIN`):** Mọi endpoint dưới `/api/v1/admin/**` yêu cầu `ROLE_ADMIN` (đã khóa trong `SecurityConfig`). Tài khoản `USER` nhận `403 FORBIDDEN`.
2. **Tôn trọng quyền riêng tư:** Quản trị viên chỉ xem thống kê tổng hợp hệ thống và thông tin tài khoản cơ bản (`email`, `displayName`, `role`, `status`, `createdAt`) — **không** truy cập hồ sơ sức khỏe, chỉ số cá nhân hay nội dung hội thoại của người dùng.
3. **An toàn khi khóa tài khoản:**
   - Không cho phép tự khóa tài khoản của chính mình (`400 SELF_LOCK_FORBIDDEN`).
   - Không cho phép khóa tài khoản `ADMIN` hoạt động cuối cùng (`409 LAST_ADMIN_PROTECTED`).
   - Khi chuyển sang `LOCKED`, lập tức thu hồi toàn bộ phiên đang hoạt động (`sessions.revoked_at = now()`).
4. **Quản lý danh mục thực phẩm (`food_lookup`):** Thêm, sửa, xóa thực phẩm (theo 100 g phần ăn được) kèm nguồn (`sourceTitle`, `sourceLocator`) và kiểm tra an toàn `imageUrl` (chỉ chấp nhận đường dẫn nội bộ `/foods/...` hoặc `https://...`). Xóa thực phẩm giữ nguyên bản chụp lịch sử trong `food_diary_entries` nhờ `ON DELETE SET NULL`.

---

## 2. Hợp đồng API (`/api/v1/admin`)
- `GET /api/v1/admin/overview` — thống kê tổng hợp hệ thống.
- `GET /api/v1/admin/users?q=&status=` — danh sách tài khoản.
- `PATCH /api/v1/admin/users/{id}/status` — chuyển trạng thái `ACTIVE` / `LOCKED`.
- `GET /api/v1/admin/foods?q=` — danh sách thực phẩm kèm nguồn.
- `POST /api/v1/admin/foods` — thêm thực phẩm mới (`201`).
- `PUT /api/v1/admin/foods/{id}` — cập nhật thực phẩm (`200`).
- `DELETE /api/v1/admin/foods/{id}` — xóa thực phẩm (`204`).
