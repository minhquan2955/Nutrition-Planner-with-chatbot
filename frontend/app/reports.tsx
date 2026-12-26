"use client";

import { useEffect, useState } from "react";
import { api, type NutritionReport, type ProfileView, type ReportDayPoint } from "../lib/api";
import { Icon, Notice, weightGoalSummary } from "./components";
import { shiftDate, vietnamDate } from "./meal-calendar";

const num = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const fullDate = (date: string) => date.split("-").reverse().join("/");

const rangeLabels: Record<"day" | "week" | "month", string> = {
  day: "1 ngày",
  week: "7 ngày",
  month: "30 ngày",
};
const rangeStep: Record<"day" | "week" | "month", number> = {
  day: 1,
  week: 7,
  month: 30,
};
const statusLabel: Record<ReportDayPoint["status"], string> = {
  EMPTY: "Chưa ghi",
  NO_TARGET: "Đã ghi",
  ON_TARGET: "Đạt chuẩn (±10%)",
  UNDER: "Dưới mục tiêu",
  OVER: "Vượt mục tiêu",
};

export function ReportsScreen({
  profile,
  openDiary,
  openProfile,
}: {
  profile: ProfileView | null;
  openDiary: () => void;
  openProfile: () => void;
}) {
  const goalInfo = weightGoalSummary(profile);
  const [range, setRange] = useState<"day" | "week" | "month">("week");
  const [endDate, setEndDate] = useState(() => vietnamDate.format(new Date()));
  const [report, setReport] = useState<NutritionReport | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    api<NutritionReport>(`/me/reports/nutrition?range=${range}&endDate=${endDate}`)
      .then(data => { if (active) { setReport(data); setError(null); } })
      .catch(err => { if (active) setError(err); });
    return () => { active = false; };
  }, [range, endDate]);

  const loading = (!report || report.range !== range || report.endDate !== endDate) && !error;
  const activePoint = report
    ? report.series.find(p => p.date === selectedDay) ?? report.series[report.series.length - 1]
    : null;

  const maxKcal = report
    ? Math.max(report.target?.kcal ?? 0, ...report.series.map(s => s.kcal), 1)
    : 1;
  const targetPct = report?.target ? Math.min(100, Math.round((report.target.kcal / maxKcal) * 100)) : null;

  return (
    <div className="report-screen">
      <div className="diary-toolbar panel">
        <div className="diary-date-nav">
          <button type="button" className="icon-btn" aria-label="Khoảng trước"
            onClick={() => setEndDate(d => shiftDate(d, -rangeStep[range]))}>
            <span className="icon-flip"><Icon name="chevron_right" /></span>
          </button>
          <label className="date-control">
            <Icon name="calendar_today" />
            {report && report.range === range && report.endDate === endDate
              ? (range === "day" ? fullDate(report.endDate) : `${fullDate(report.startDate)} – ${fullDate(report.endDate)}`)
              : fullDate(endDate)}
            <Icon name="chevron_right" />
            <input aria-label="Ngày kết thúc báo cáo" type="date" min="0001-01-01" max="9999-12-31" value={endDate}
              onChange={e => { if (e.target.validity.valid && e.target.value) setEndDate(e.target.value); }} />
          </label>
          <button type="button" className="icon-btn" aria-label="Khoảng sau"
            onClick={() => setEndDate(d => shiftDate(d, rangeStep[range]))}>
            <Icon name="chevron_right" />
          </button>
          <button type="button" className="text-button" onClick={() => setEndDate(vietnamDate.format(new Date()))}>
            Hôm nay
          </button>
        </div>
        <div className="grocery-mode-toggle" role="group" aria-label="Chế độ báo cáo">
          {(["day", "week", "month"] as const).map(r => (
            <button key={r} type="button" className={range === r ? "primary-btn" : "secondary-btn"}
              onClick={() => { setRange(r); setSelectedDay(null); }}>
              {rangeLabels[r]}
            </button>
          ))}
        </div>
      </div>

      <Notice error={error} />
      {loading && <p role="status" className="muted">Đang tổng hợp báo cáo dinh dưỡng…</p>}

      {!loading && report && (
        <>
          {!report.target && (
            <div className="notice" role="status">
              Chưa có mục tiêu kcal từ hồ sơ người trưởng thành nên chưa thể đánh giá tỷ lệ tuân thủ ±10%.{" "}
              <button type="button" className="text-button" onClick={openProfile}>Cập nhật hồ sơ →</button>
            </div>
          )}

          <section className="report-kpi-grid" aria-label="Chỉ số tổng hợp">
            <div className="panel intake-kpi">
              <span>Trung bình thực nạp</span>
              <strong>{report.loggedDays > 0 ? num.format(report.avgKcal) : "0"} <small>kcal/ngày</small></strong>
              <small>{report.target ? `Mục tiêu: ${num.format(report.target.kcal)} kcal` : "Chưa có mục tiêu"}</small>
            </div>
            <div className="panel intake-kpi">
              <span>Tuân thủ mục tiêu (±10%)</span>
              <strong>
                {report.complianceRatePct != null ? `${num.format(report.complianceRatePct)}%` : "—"}
              </strong>
              <small>
                {report.target && report.loggedDays > 0
                  ? `${report.onTargetDays} đạt · ${report.underTargetDays} thiếu · ${report.overTargetDays} vượt`
                  : "Cần hồ sơ & ngày đã ghi"}
              </small>
            </div>
            <div className="panel intake-kpi">
              <span>Số ngày đã ghi nhật ký</span>
              <strong>{report.loggedDays} <small>/ {report.days} ngày</small></strong>
              <small>Tổng {num.format(report.totalKcal)} kcal thực nạp</small>
            </div>
            <div className="panel intake-kpi">
              <span>Xu hướng cân nặng</span>
              <strong>
                {report.weightDelta != null
                  ? `${report.weightDelta > 0 ? "+" : ""}${num.format(report.weightDelta)} kg`
                  : report.weightEnd != null ? `${num.format(report.weightEnd)} kg` : "—"}
              </strong>
              <small>
                {report.weightTrend.length >= 2
                  ? `${num.format(report.weightStart!)} → ${num.format(report.weightEnd!)} kg`
                  : report.weightTrend.length === 1 ? "Cần ít nhất 2 lần cân" : "Chưa có bản ghi cân nặng"}
              </small>
            </div>
          </section>

          {report.loggedDays === 0 ? (
            <section className="panel track-empty">
              <p>
                Chưa có bản ghi Nhật ký ăn uống nào{" "}
                {report.startDate === report.endDate
                  ? `trong ngày ${fullDate(report.startDate)}`
                  : `trong khoảng ${fullDate(report.startDate)} – ${fullDate(report.endDate)}`}.
              </p>
              <small>Báo cáo chỉ tổng hợp từ dữ liệu ăn uống thực tế, không dùng số liệu dự kiến hay số liệu giả.</small>
              <div style={{ marginTop: 12 }}>
                <button type="button" className="primary-btn" onClick={openDiary}>
                  <Icon name="add" />Ghi nhật ký ăn ngay
                </button>
              </div>
            </section>
          ) : (
            <>
              <section className="panel report-chart-panel">
                <div className="panel-heading">
                  <h2><Icon name="monitoring" />Biểu đồ Calories thực nạp so với mục tiêu</h2>
                  <div className="report-legend">
                    <span><i className="legend-dot on" />Đạt (±10%)</span>
                    <span><i className="legend-dot under" />Thiếu</span>
                    <span><i className="legend-dot over" />Vượt</span>
                  </div>
                </div>

                <div className={`report-bars-wrap${range === "month" ? " dense" : ""}`}>
                  {targetPct != null && (
                    <div className="report-target-line" style={{ bottom: `${targetPct}%` }}
                      title={`Mục tiêu: ${num.format(report.target!.kcal)} kcal`}>
                      <span>Mục tiêu {num.format(report.target!.kcal)}</span>
                    </div>
                  )}
                  <div className="report-bars" style={{ gridTemplateColumns: `repeat(${report.series.length}, minmax(0, 1fr))` }}>
                    {report.series.map(point => {
                      const heightPct = point.entryCount > 0 ? Math.max(4, Math.min(100, Math.round((point.kcal / maxKcal) * 100))) : 0;
                      const isActive = activePoint?.date === point.date;
                      return (
                        <button key={point.date} type="button"
                          className={`report-bar-col status-${point.status.toLowerCase()}${isActive ? " active" : ""}`}
                          aria-pressed={isActive}
                          aria-label={`${fullDate(point.date)}: ${num.format(point.kcal)} kcal (${statusLabel[point.status]})`}
                          onClick={() => setSelectedDay(point.date)}>
                          <span className="report-bar-track">
                            {point.entryCount > 0 && <span className="report-bar-fill" style={{ height: `${heightPct}%` }} />}
                          </span>
                          <span className="report-bar-label">
                            {range === "month"
                              ? (Number(point.date.slice(8, 10)) % 5 === 1 || point.date === report.endDate ? point.date.slice(8, 10) : "")
                              : `${point.date.slice(8, 10)}/${point.date.slice(5, 7)}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activePoint && (
                  <div className="report-selected-day">
                    <strong>Ngày {fullDate(activePoint.date)}</strong>
                    <span>{statusLabel[activePoint.status]} · {activePoint.entryCount} món</span>
                    <span>
                      <b>{num.format(activePoint.kcal)} kcal</b> · P {num.format(activePoint.proteinG)}g · C {num.format(activePoint.carbohydrateG)}g · F {num.format(activePoint.fatG)}g
                    </span>
                  </div>
                )}
              </section>

              <div className="report-two-col">
                <section className="panel report-macro-panel">
                  <h2><Icon name="local_fire_department" />Cân bằng Đạm – Tinh bột – Chất béo</h2>
                  <div className="macro-stacked-bar" aria-label="Tỷ lệ năng lượng từ Macro">
                    <span className="macro-p" style={{ width: `${report.macroShare.proteinPct}%` }}
                      title={`Protein ${report.macroShare.proteinPct}%`} />
                    <span className="macro-c" style={{ width: `${report.macroShare.carbohydratePct}%` }}
                      title={`Carb ${report.macroShare.carbohydratePct}%`} />
                    <span className="macro-f" style={{ width: `${report.macroShare.fatPct}%` }}
                      title={`Fat ${report.macroShare.fatPct}%`} />
                  </div>
                  <ul className="macro-breakdown-list">
                    <li>
                      <span><i className="legend-dot macro-p" />Protein (Đạm)</span>
                      <b>{num.format(report.avgProteinG)} g/ngày ({num.format(report.macroShare.proteinPct)}%)</b>
                      {report.target && <small>Mục tiêu: {num.format(report.target.proteinG)} g</small>}
                    </li>
                    <li>
                      <span><i className="legend-dot macro-c" />Carbohydrate (Tinh bột)</span>
                      <b>{num.format(report.avgCarbG)} g/ngày ({num.format(report.macroShare.carbohydratePct)}%)</b>
                      {report.target && <small>Mục tiêu: {num.format(report.target.carbohydrateG)} g</small>}
                    </li>
                    <li>
                      <span><i className="legend-dot macro-f" />Fat (Chất béo)</span>
                      <b>{num.format(report.avgFatG)} g/ngày ({num.format(report.macroShare.fatPct)}%)</b>
                      {report.target && <small>Mục tiêu: {num.format(report.target.fatG)} g</small>}
                    </li>
                  </ul>
                </section>

                <section className="panel report-body-panel">
                  <h2><Icon name="monitor_weight" />Cân nặng &amp; Lượng nước</h2>
                  <div className="report-water-row">
                    <span><Icon name="water_drop" />Nước uống trung bình</span>
                    <strong>
                      {report.waterLoggedDays > 0 ? `${num.format(report.avgWaterMl)} ml/ngày` : "Chưa ghi"}
                    </strong>
                    <small>
                      {report.waterLoggedDays > 0
                        ? `${report.waterLoggedDays} ngày có ghi${report.target ? ` · Mục tiêu ${num.format(report.target.waterMl)} ml` : ""}`
                        : "Ghi lượng nước tại mục Tổng quan"}
                    </small>
                  </div>
                  {goalInfo && (
                    <div className="weight-goal-banner compact" data-reached={goalInfo.reached}>
                      <div className="weight-goal-head">
                        <span>Mục tiêu cân nặng</span>
                        <strong>{num.format(goalInfo.currentKg)} kg → {num.format(goalInfo.targetKg)} kg</strong>
                      </div>
                      {goalInfo.goal === "MAINTAIN" ? (
                        <p>Duy trì quanh mốc <b>{num.format(goalInfo.targetKg)} kg</b>.</p>
                      ) : goalInfo.reached ? (
                        <p>Đã đạt mục tiêu <b>{num.format(goalInfo.targetKg)} kg</b>!</p>
                      ) : (
                        <p>
                          Còn <b>{num.format(goalInfo.remainingKg)} kg</b>
                          {goalInfo.estimatedWeeks != null && <> · Ước tính ~<b>{goalInfo.estimatedWeeks} tuần</b></>}
                        </p>
                      )}
                    </div>
                  )}
                  {report.weightTrend.length > 0 ? (
                    <ul className="weight-history-list">
                      {report.weightTrend.slice(-6).map(pt => (
                        <li key={pt.date}>
                          <span>{fullDate(pt.date)}</span>
                          <b>{num.format(pt.amount)} kg</b>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Chưa có bản ghi cân nặng trong khoảng thời gian này.</p>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
