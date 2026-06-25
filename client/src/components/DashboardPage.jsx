import { useEffect, useState, useCallback } from "react";
import { Sparkles, Loader2, Download, FileText, ChevronDown, ChevronUp, AlertCircle } from "lucide-react";
import { api, ApiError } from "../api/client.js";
import { SentimentPie, ResponsesOverTime, ScaleAverageBar, ChoiceDistributionBar } from "./DashboardCharts.jsx";

export default function DashboardPage({ forms, activeFormId, setActiveFormId, showToast }) {
  const [responses, setResponses] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [insight, setInsight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState(null);
  const [logOpen, setLogOpen] = useState(false);
  const [log, setLog] = useState([]);

  const activeForm = forms.find((f) => f.id === activeFormId);

  const loadData = useCallback(async () => {
    if (!activeFormId) return;
    setLoading(true);
    try {
      const [{ form }, { responses }, { insight }] = await Promise.all([
        api.getFormFull(activeFormId),
        api.getResponses(activeFormId),
        api.getLatestInsight(activeFormId),
      ]);
      setQuestions(form.questions);
      setResponses(responses);
      setInsight(insight);
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Не удалось загрузить данные");
    } finally {
      setLoading(false);
    }
  }, [activeFormId, showToast]);

  useEffect(() => { loadData(); }, [loadData]);

  async function handleGenerate() {
    setGenerating(true);
    setGenError(null);
    try {
      const { insight } = await api.generateInsights(activeFormId);
      setInsight(insight);
      await loadData(); // подтянуть обновлённую тональность по ответам
      showToast("ИИ-сводка сгенерирована");
    } catch (err) {
      setGenError(err instanceof ApiError ? err.message : "Не удалось получить сводку от ИИ");
    } finally {
      setGenerating(false);
    }
  }

  async function toggleLog() {
    if (!logOpen) {
      try {
        const { log } = await api.getAiLog();
        setLog(log);
      } catch {
        // тихо игнорируем — не критично для основного функционала
      }
    }
    setLogOpen((v) => !v);
  }

  if (forms.length === 0) {
    return (
      <div className="voc-empty">
        <FileText size={28} style={{ marginBottom: 10 }} />
        <p>Опросов ещё нет. Перейдите в «Конструктор», чтобы создать первый.</p>
      </div>
    );
  }

  const avgScale = (() => {
    const vals = responses.flatMap((r) => r.answers.filter((a) => a.value_number != null).map((a) => Number(a.value_number)));
    return vals.length ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(2) : "—";
  })();

  const sentimentCounts = insight?.sentiment_counts || {};

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <select value={activeFormId || ""} onChange={(e) => setActiveFormId(e.target.value)} style={{ minWidth: 260 }}>
          {forms.map((f) => (
            <option key={f.id} value={f.id}>{f.title}</option>
          ))}
        </select>
        <span className="voc-stamp">{responses.length} ответ(ов)</span>
      </div>

      {loading ? (
        <div style={{ padding: 60, textAlign: "center" }}><Loader2 className="voc-spin" size={20} color="var(--ink-400)" /></div>
      ) : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 20 }}>
            <HeroMetric label="Средняя оценка" value={avgScale} />
            <HeroMetric label="Всего ответов" value={responses.length} />
            <HeroMetric
              label="Последняя сводка"
              value={insight ? new Date(insight.created_at).toLocaleDateString("ru-RU") : "—"}
              small
            />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 20 }}>
            <div className="voc-card">
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>Тональность ответов</h3>
              <SentimentPie counts={sentimentCounts} />
            </div>
            <div className="voc-card">
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>Ответы по дням</h3>
              <ResponsesOverTime responses={responses} />
            </div>
            <div className="voc-card">
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>Средние оценки по шкале</h3>
              <ScaleAverageBar responses={responses} questions={questions} />
            </div>
            <div className="voc-card">
              <h3 style={{ fontSize: 14, marginBottom: 10 }}>Распределение по вариантам</h3>
              <ChoiceDistributionBar responses={responses} questions={questions} />
            </div>
          </div>

          <div className="voc-card" style={{ marginBottom: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 7 }}>
                <Sparkles size={16} color="var(--ink-blue)" /> ИИ-сводка
              </h3>
              <div style={{ display: "flex", gap: 8 }}>
                <button className="voc-btn voc-btn-primary" onClick={handleGenerate} disabled={generating || responses.length === 0}>
                  {generating ? <Loader2 size={14} className="voc-spin" /> : <Sparkles size={14} />}
                  {generating ? "Анализируем…" : "Сгенерировать ИИ-сводку"}
                </button>
                {insight && (
                  <a href={api.exportInsightsMdUrl(activeFormId)} className="voc-btn voc-btn-secondary">
                    <Download size={13} /> Сводка (Markdown)
                  </a>
                )}
                <a href={api.exportCsvUrl(activeFormId)} className="voc-btn voc-btn-secondary">
                  <Download size={13} /> Ответы (CSV)
                </a>
              </div>
            </div>

            {genError && (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-start", color: "var(--rust)", fontSize: 13, marginBottom: 12, padding: 10, background: "rgba(168,93,63,0.08)", borderRadius: 6 }}>
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
                <span>{genError}</span>
              </div>
            )}

            {!insight ? (
              <p style={{ color: "var(--ink-400)", fontSize: 13.5 }}>Сводка ещё не сгенерирована. Нажмите кнопку выше, чтобы запустить анализ {responses.length} ответов через Gemini.</p>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                <div>
                  <SubHeading text="Хвалят" color="var(--moss)" />
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                    {(insight.top_positive || []).map((t, i) => <li key={i} style={{ marginBottom: 4 }}>{t}</li>)}
                  </ul>
                </div>
                <div>
                  <SubHeading text="Критикуют" color="var(--rust)" />
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                    {(insight.top_negative || []).map((t, i) => <li key={i} style={{ marginBottom: 4 }}>{t}</li>)}
                  </ul>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <SubHeading text="Резюме" color="var(--ink-blue)" />
                  <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: 0 }}>{insight.summary}</p>
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <SubHeading text="Рекомендации" color="var(--ink-blue)" />
                  <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
                    {(insight.recommendations || []).map((r, i) => <li key={i} style={{ marginBottom: 4 }}>{r}</li>)}
                  </ol>
                </div>
              </div>
            )}
          </div>

          <div className="voc-card">
            <button onClick={toggleLog} style={{ background: "none", border: "none", padding: 0, display: "flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 600, width: "100%", justifyContent: "space-between" }}>
              <span>Журнал обращений к ИИ-API</span>
              {logOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
            {logOpen && (
              <div style={{ marginTop: 14, maxHeight: 260, overflowY: "auto" }}>
                {log.length === 0 ? (
                  <p style={{ color: "var(--ink-400)", fontSize: 13 }}>Обращений пока не было.</p>
                ) : (
                  <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "var(--ink-400)", borderBottom: "1px solid var(--paper-100)" }}>
                        <th style={{ padding: "6px 8px" }}>Время</th>
                        <th style={{ padding: "6px 8px" }}>Статус</th>
                        <th style={{ padding: "6px 8px" }}>Попытка</th>
                        <th style={{ padding: "6px 8px" }}>HTTP</th>
                        <th style={{ padding: "6px 8px" }}>Длительность</th>
                      </tr>
                    </thead>
                    <tbody>
                      {log.map((entry) => (
                        <tr key={entry.id} style={{ borderBottom: "1px solid var(--paper-50)" }}>
                          <td style={{ padding: "6px 8px" }}>{new Date(entry.created_at).toLocaleString("ru-RU")}</td>
                          <td style={{ padding: "6px 8px" }}>
                            <span className={`voc-badge voc-badge-${entry.status === "success" ? "positive" : entry.status === "rate_limited" ? "neutral" : "negative"}`}>
                              {entry.status === "success" ? "успех" : entry.status === "rate_limited" ? "429" : "ошибка"}
                            </span>
                          </td>
                          <td style={{ padding: "6px 8px" }}>{entry.attempt}</td>
                          <td style={{ padding: "6px 8px" }}>{entry.http_status || "—"}</td>
                          <td style={{ padding: "6px 8px" }}>{entry.duration_ms ? `${entry.duration_ms} мс` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function HeroMetric({ label, value, small }) {
  return (
    <div className="voc-card">
      <div style={{ fontSize: 11.5, color: "var(--ink-400)", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 6 }}>{label}</div>
      <div style={{ fontFamily: "var(--font-display)", fontSize: small ? 16 : 28, fontWeight: 600 }}>{value}</div>
    </div>
  );
}

function SubHeading({ text, color }) {
  return (
    <div style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em", color, marginBottom: 8 }}>{text}</div>
  );
}
