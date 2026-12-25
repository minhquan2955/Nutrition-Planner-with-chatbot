"use client";

import Link from "next/link";
import { useState } from "react";
import { api, type PublicCalculatorResult } from "../../lib/api";
import { Icon, Notice } from "../components";
import { PublicShell } from "../public-shell";

const num = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

export default function PublicCalculatorPage() {
  const [birthDate, setBirthDate] = useState("2000-01-15");
  const [sexForFormula, setSexForFormula] = useState<"MALE" | "FEMALE">("MALE");
  const [heightCm, setHeightCm] = useState("170");
  const [weightKg, setWeightKg] = useState("65");
  const [activityLevel, setActivityLevel] = useState("MODERATE");
  const [goal, setGoal] = useState("MAINTAIN");
  const [result, setResult] = useState<PublicCalculatorResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<PublicCalculatorResult>("/public/calculator", "POST", {
        birthDate,
        sexForFormula,
        heightCm: Number(heightCm),
        weightKg: Number(weightKg),
        activityLevel,
        goal,
      });
      setResult(res);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PublicShell
      active="calculator"
      title="Máy tính BMI, BMR & TDEE"
      description="Ước tính nhanh nhu cầu năng lượng, Protein, Carb, Fat và lượng nước mỗi ngày theo công thức Mifflin-St Jeor — không cần đăng nhập."
    >
      <div className="calc-grid">
        <section className="panel calc-form-panel">
          <h2><Icon name="monitor_weight" />Nhập thông số cơ thể</h2>
          <Notice error={error} />
          <form onSubmit={submit} className="diary-form">
            <div className="diary-form-row">
              <label className="field">
                <span>Ngày sinh</span>
                <input type="date" value={birthDate} onChange={e => setBirthDate(e.target.value)} required />
              </label>
              <label className="field">
                <span>Giới tính (cho công thức)</span>
                <select value={sexForFormula} onChange={e => setSexForFormula(e.target.value as "MALE" | "FEMALE")}>
                  <option value="MALE">Nam</option>
                  <option value="FEMALE">Nữ</option>
                </select>
              </label>
            </div>
            <div className="diary-form-row">
              <label className="field">
                <span>Chiều cao (cm)</span>
                <input type="number" min="50" max="300" step="0.1" value={heightCm}
                  onChange={e => setHeightCm(e.target.value)} required />
              </label>
              <label className="field">
                <span>Cân nặng (kg)</span>
                <input type="number" min="15" max="500" step="0.1" value={weightKg}
                  onChange={e => setWeightKg(e.target.value)} required />
              </label>
            </div>
            <label className="field">
              <span>Mức độ vận động</span>
              <select value={activityLevel} onChange={e => setActivityLevel(e.target.value)}>
                <option value="SEDENTARY">Ít vận động (làm việc văn phòng)</option>
                <option value="LIGHT">Nhẹ (tập 1–3 ngày/tuần)</option>
                <option value="MODERATE">Trung bình (tập 3–5 ngày/tuần)</option>
                <option value="ACTIVE">Năng động (tập 6–7 ngày/tuần)</option>
                <option value="VERY_ACTIVE">Rất nặng (lao động/tập 2 buổi/ngày)</option>
              </select>
            </label>
            <label className="field">
              <span>Mục tiêu dinh dưỡng</span>
              <select value={goal} onChange={e => setGoal(e.target.value)}>
                <option value="MAINTAIN">Giữ cân</option>
                <option value="LOSE">Giảm cân</option>
                <option value="GAIN">Tăng cân</option>
                <option value="MUSCLE">Tăng cơ</option>
              </select>
            </label>
            <button type="submit" className="primary-btn" disabled={busy}>
              <Icon name="monitoring" />{busy ? "Đang tính toán..." : "Tính chỉ số dinh dưỡng"}
            </button>
          </form>
        </section>

        <section className="panel calc-result-panel" aria-live="polite">
          <h2><Icon name="local_fire_department" />Kết quả ước tính</h2>
          {!result && (
            <div className="track-empty">
              <p>Điền thông số bên trái và bấm <strong>Tính chỉ số dinh dưỡng</strong> để xem kết quả ngay lập tức.</p>
            </div>
          )}

          {result && !result.adult && (
            <div className="notice" role="status">
              Người dùng hiện {result.age} tuổi (dưới 18 tuổi). Công thức ước tính BMR/TDEE trong hệ thống chỉ áp dụng cho người trưởng thành từ 18 tuổi trở lên.
            </div>
          )}

          {result && result.adult && result.metrics && (
            <div className="calc-result-body">
              <div className="intake-kpi-grid">
                <div className="intake-kpi">
                  <span>BMI ({result.bmiCategory})</span>
                  <strong>{num.format(result.metrics.bmi)} <small>kg/m²</small></strong>
                </div>
                <div className="intake-kpi">
                  <span>BMR / REE ước tính</span>
                  <strong>{num.format(result.metrics.estimatedBmr)} <small>kcal</small></strong>
                </div>
                <div className="intake-kpi">
                  <span>TDEE ước tính</span>
                  <strong>{num.format(result.metrics.tdee)} <small>kcal</small></strong>
                </div>
              </div>

              <div className="calc-target-highlight">
                <span>Mức năng lượng mục tiêu mỗi ngày</span>
                <strong>{num.format(result.metrics.targetKcal)} kcal</strong>
              </div>

              <div className="intake-macros">
                <span>Protein: <b>{num.format(result.metrics.proteinG)} g</b></span>
                <span>Carb: <b>{num.format(result.metrics.carbohydrateG)} g</b></span>
                <span>Fat: <b>{num.format(result.metrics.fatG)} g</b></span>
                <span>Nước: <b>{num.format(result.metrics.waterMl / 1000)} lít</b></span>
              </div>

              <p className="muted">
                Công thức: {result.formulaName} ({result.ruleVersion}). Nguồn: {result.sourceReference}. Thông số chỉ mang tính tham khảo.
              </p>

              <div className="calc-cta-box">
                <p>Muốn lưu hồ sơ, lên thực đơn AI 7 ngày và theo dõi nhật ký ăn uống thực tế?</p>
                <Link href="/app" className="primary-btn">
                  Tạo tài khoản miễn phí <Icon name="arrow_forward" />
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </PublicShell>
  );
}
