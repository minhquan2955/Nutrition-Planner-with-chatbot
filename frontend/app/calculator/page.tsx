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
  const [targetWeightKg, setTargetWeightKg] = useState("65");
  const [result, setResult] = useState<PublicCalculatorResult | null>(null);
  const [resultGoal, setResultGoal] = useState<{ currentKg: number; targetKg: number; heightCm: number; goal: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const isMaintain = goal === "MAINTAIN";
  const effectiveTarget = Number(isMaintain ? weightKg : targetWeightKg);
  const parsedHeight = Number(heightCm);
  const targetBmiPreview = effectiveTarget > 0 && parsedHeight > 0 ? effectiveTarget / ((parsedHeight / 100) ** 2) : null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const w = Number(weightKg);
    const h = Number(heightCm);
    const tw = isMaintain ? w : Number(targetWeightKg);
    if (!isMaintain) {
      if (!Number.isFinite(tw) || tw <= 0 || tw > 500) {
        setError(new Error("Vui lòng nhập cân nặng mục tiêu hợp lệ (lớn hơn 0 và không quá 500 kg)."));
        return;
      }
      if (goal === "LOSE" && tw >= w) {
        setError(new Error("Với mục tiêu giảm cân, cân nặng mục tiêu cần nhỏ hơn cân nặng hiện tại."));
        return;
      }
      if (goal === "GAIN" && tw <= w) {
        setError(new Error("Với mục tiêu tăng cân, cân nặng mục tiêu cần lớn hơn cân nặng hiện tại."));
        return;
      }
      if (goal === "MUSCLE" && tw < w) {
        setError(new Error("Với mục tiêu tăng cơ, cân nặng mục tiêu cần lớn hơn hoặc bằng cân nặng hiện tại."));
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api<PublicCalculatorResult>("/public/calculator", "POST", {
        birthDate,
        sexForFormula,
        heightCm: h,
        weightKg: w,
        activityLevel,
        goal,
      });
      setResult(res);
      setResultGoal({ currentKg: w, targetKg: tw, heightCm: h, goal });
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
                <span>Giới tính</span>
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
            <div className="diary-form-row">
              <label className="field">
                <span>Mục tiêu dinh dưỡng</span>
                <select value={goal} onChange={e => {
                  const next = e.target.value;
                  setGoal(next);
                  if (next === "MAINTAIN") setTargetWeightKg(weightKg);
                }}>
                  <option value="MAINTAIN">Duy trì cân nặng</option>
                  <option value="LOSE">Giảm cân</option>
                  <option value="GAIN">Tăng cân</option>
                  <option value="MUSCLE">Tăng cơ</option>
                </select>
              </label>
              <label className="field">
                <span>Cân nặng mục tiêu (kg)</span>
                <input type="number" min="15" max="500" step="0.1"
                  required={!isMaintain} readOnly={isMaintain}
                  value={isMaintain ? weightKg : targetWeightKg}
                  onChange={e => setTargetWeightKg(e.target.value)}
                  placeholder={goal === "LOSE" ? "Ví dụ: 60" : "Ví dụ: 70"} />
              </label>
            </div>
            <small className="muted">
              {isMaintain
                ? "Tự động bằng cân nặng hiện tại khi chọn Duy trì cân nặng."
                : targetBmiPreview != null && targetBmiPreview < 18.5
                  ? `Lưu ý an toàn: BMI ở mốc này khoảng ${num.format(targetBmiPreview)} (< 18,5 · thiếu cân). Bạn nên cân nhắc mốc an toàn hơn.`
                  : goal === "LOSE" ? "Nhập cân nặng nhỏ hơn cân hiện tại."
                    : goal === "GAIN" ? "Nhập cân nặng lớn hơn cân hiện tại."
                      : "Nhập cân nặng lớn hơn hoặc bằng cân hiện tại."}
            </small>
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

              {resultGoal && (() => {
                const remainingKg = Math.abs(resultGoal.targetKg - resultGoal.currentKg);
                const dailyDelta = Math.abs(result.metrics.tdee - result.metrics.targetKcal);
                const estWeeks = remainingKg > 0 && dailyDelta >= 50
                  ? Math.max(1, Math.round((remainingKg * 7700) / (dailyDelta * 7)))
                  : null;
                const tBmi = resultGoal.heightCm > 0 ? resultGoal.targetKg / ((resultGoal.heightCm / 100) ** 2) : null;
                return (
                  <div className="weight-goal-banner" data-reached={resultGoal.goal === "MAINTAIN"}>
                    <div className="weight-goal-head">
                      <span><Icon name="monitor_weight" />Lộ trình cân nặng mục tiêu</span>
                      <strong>{num.format(resultGoal.currentKg)} kg → {num.format(resultGoal.targetKg)} kg</strong>
                    </div>
                    {resultGoal.goal === "MAINTAIN" ? (
                      <p>Duy trì cân nặng ổn định quanh mốc <b>{num.format(resultGoal.targetKg)} kg</b>.</p>
                    ) : (
                      <p>
                        Còn <b>{num.format(remainingKg)} kg</b>
                        {estWeeks != null && <> · Ước tính khoảng <b>{estWeeks} tuần</b> nếu duy trì đều mức calo mục tiêu (1 kg ≈ 7.700 kcal)</>}.
                      </p>
                    )}
                    {tBmi != null && tBmi < 18.5 && (
                      <small>Lưu ý an toàn: BMI ở cân nặng mục tiêu là {num.format(tBmi)} (&lt; 18,5 · thiếu cân).</small>
                    )}
                  </div>
                );
              })()}

              <p className="muted">
                Công thức: {result.formulaName} ({result.ruleVersion}). Nguồn: {result.sourceReference}. Thông số chỉ mang tính tham khảo.
              </p>

              <div className="calc-cta-box">
                <p>Muốn lưu hồ sơ, lên thực đơn AI 7 ngày và theo dõi nhật ký ăn uống thực tế?</p>
                <Link href="/app?mode=register" className="primary-btn">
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
