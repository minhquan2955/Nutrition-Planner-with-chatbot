"use client";

import Link from "next/link";
import { Icon } from "../../components";

const upcomingModules = [
  {
    milestone: "M3",
    title: "Thống kê tổng quan & Quản lý người dùng",
    description: "Xem số lượng tài khoản hoạt động/bị khóa, tìm kiếm tài khoản và khóa hoặc mở khóa phiên truy cập.",
  },
  {
    milestone: "M4",
    title: "Quản trị danh mục thực phẩm, nguyên liệu & công thức",
    description: "Cập nhật bảng tra cứu 100 g phần ăn được, nguyên liệu và công thức mẫu trực tiếp trên giao diện.",
  },
  {
    milestone: "M4",
    title: "Giám sát tác vụ AI & Nhật ký kiểm toán (Audit Logs)",
    description: "Theo dõi trạng thái tác vụ tạo thực đơn, xử lý PDF, mã lỗi và lịch sử thao tác quản trị.",
  },
  {
    milestone: "M6",
    title: "Quản trị bài viết Blog & Phản hồi người dùng",
    description: "Xuất bản bài viết dinh dưỡng công khai và xử lý phản hồi chatbot theo bản chụp ngữ cảnh được chia sẻ.",
  },
] as const;

export default function AdminDashboardPage() {
  return (
    <div style={{ display: "grid", gap: "20px" }}>
      <section className="panel" aria-labelledby="admin-active-heading">
        <div className="section-title">
          <span className="icon-well"><Icon name="picture_as_pdf" /></span>
          <div>
            <h2 id="admin-active-heading">Kho tài liệu RAG (Đang hoạt động)</h2>
            <p className="muted">
              Nạp tài liệu PDF, đối chiếu đoạn trích với trang gốc và kích hoạt hoặc thu hồi nguồn cho trợ lý Greenie.
            </p>
          </div>
        </div>
        <div className="form-actions" style={{ justifyContent: "flex-start", marginTop: "16px" }}>
          <Link href="/admin/rag-documents" className="primary">
            Mở quản lý tài liệu RAG
            <Icon name="arrow_forward" />
          </Link>
        </div>
      </section>

      <section className="panel" aria-labelledby="admin-roadmap-heading">
        <div className="panel-heading" style={{ marginBottom: "14px" }}>
          <h2 id="admin-roadmap-heading">Phân hệ quản trị theo lộ trình mở rộng</h2>
          <span className="pill">Khung M1</span>
        </div>
        <p className="muted" style={{ marginBottom: "16px" }}>
          Số liệu thống kê vận hành sẽ được nối API thật tại Milestone M3 (không hiển thị số liệu giả).
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "14px" }}>
          {upcomingModules.map(item => (
            <article
              key={item.title}
              style={{
                padding: "16px",
                border: "1px solid var(--line)",
                borderRadius: "var(--radius)",
                background: "var(--input-surface)",
                display: "grid",
                gap: "8px",
              }}
            >
              <span className="pill" style={{ width: "fit-content" }}>{item.milestone}</span>
              <h3 style={{ fontSize: "15px", fontWeight: 700 }}>{item.title}</h3>
              <p className="muted" style={{ fontSize: "13px" }}>{item.description}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
