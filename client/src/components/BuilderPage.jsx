import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2, Copy, Check, Loader2 } from "lucide-react";
import { api, ApiError } from "../api/client.js";

function emptyQuestion(type) {
  if (type === "scale") return { type: "scale", label: "", scaleMin: 1, scaleMax: 5 };
  if (type === "choice") return { type: "choice", label: "", options: ["", ""] };
  return { type: "text", label: "" };
}

export default function BuilderPage({ forms, onCreated, showToast }) {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState([emptyQuestion("scale")]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  function updateQuestion(idx, patch) {
    setQuestions((qs) => qs.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }
  function removeQuestion(idx) {
    setQuestions((qs) => qs.filter((_, i) => i !== idx));
  }
  function addQuestion(type) {
    setQuestions((qs) => [...qs, emptyQuestion(type)]);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError(null);

    if (!title.trim()) return setError("Укажите название опроса");
    if (questions.length === 0) return setError("Добавьте хотя бы один вопрос");
    for (const q of questions) {
      if (!q.label.trim()) return setError("У каждого вопроса должен быть текст");
      if (q.type === "choice" && q.options.filter((o) => o.trim()).length < 2) {
        return setError('Вопрос с выбором требует минимум 2 заполненных варианта');
      }
    }

    setSaving(true);
    try {
      await api.createForm({ title: title.trim(), description: description.trim(), questions });
      showToast("Опрос создан");
      setTitle("");
      setDescription("");
      setQuestions([emptyQuestion("scale")]);
      onCreated();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить опрос");
    } finally {
      setSaving(false);
    }
  }

  function copyLink(formId) {
    const url = `${window.location.origin}/survey/${formId}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(formId);
    showToast("Ссылка на опрос скопирована");
    setTimeout(() => setCopiedId(null), 1800);
  }

  async function handleDelete(formId) {
    if (!confirm("Удалить опрос вместе со всеми ответами? Это необратимо.")) return;
    try {
      await api.deleteForm(formId);
      showToast("Опрос удалён");
      onCreated();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Не удалось удалить опрос");
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 360px", gap: 24, alignItems: "start" }}>
      <form onSubmit={handleSave} className="voc-card">
        <h2 style={{ fontSize: 18, marginBottom: 16 }}>Новый опрос</h2>

        <label style={{ display: "block", fontSize: 12.5, color: "var(--ink-600)", marginBottom: 5 }}>Название</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: "100%", marginBottom: 14 }} />

        <label style={{ display: "block", fontSize: 12.5, color: "var(--ink-600)", marginBottom: 5 }}>Описание (необязательно)</label>
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} style={{ width: "100%", marginBottom: 18, resize: "vertical" }} />

        {questions.map((q, idx) => (
          <div key={idx} className="voc-card" style={{ marginBottom: 12, background: "var(--paper-50)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 10 }}>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11, textTransform: "uppercase", color: "var(--ink-400)" }}>
                Вопрос {idx + 1} · {q.type === "text" ? "текст" : q.type === "scale" ? "шкала" : "выбор"}
              </span>
              <button type="button" onClick={() => removeQuestion(idx)} className="voc-btn voc-btn-ghost" style={{ padding: 2 }}>
                <Trash2 size={14} color="var(--rust)" />
              </button>
            </div>
            <input
              value={q.label}
              onChange={(e) => updateQuestion(idx, { label: e.target.value })}
              placeholder="Текст вопроса"
              style={{ width: "100%", marginBottom: 8 }}
            />
            {q.type === "scale" && (
              <div style={{ display: "flex", gap: 8 }}>
                <input type="number" value={q.scaleMin} onChange={(e) => updateQuestion(idx, { scaleMin: Number(e.target.value) })} style={{ width: 70 }} />
                <span style={{ alignSelf: "center", color: "var(--ink-400)" }}>—</span>
                <input type="number" value={q.scaleMax} onChange={(e) => updateQuestion(idx, { scaleMax: Number(e.target.value) })} style={{ width: 70 }} />
              </div>
            )}
            {q.type === "choice" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {q.options.map((opt, oIdx) => (
                  <div key={oIdx} style={{ display: "flex", gap: 6 }}>
                    <input
                      value={opt}
                      onChange={(e) => {
                        const next = [...q.options];
                        next[oIdx] = e.target.value;
                        updateQuestion(idx, { options: next });
                      }}
                      placeholder={`Вариант ${oIdx + 1}`}
                      style={{ flex: 1 }}
                    />
                    {q.options.length > 2 && (
                      <button type="button" className="voc-btn voc-btn-ghost" onClick={() => updateQuestion(idx, { options: q.options.filter((_, i) => i !== oIdx) })}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ))}
                <button type="button" className="voc-btn voc-btn-secondary" style={{ alignSelf: "flex-start", fontSize: 12 }} onClick={() => updateQuestion(idx, { options: [...q.options, ""] })}>
                  <Plus size={12} /> Вариант
                </button>
              </div>
            )}
          </div>
        ))}

        <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
          <button type="button" className="voc-btn voc-btn-secondary" onClick={() => addQuestion("text")}><Plus size={13} /> Текст</button>
          <button type="button" className="voc-btn voc-btn-secondary" onClick={() => addQuestion("scale")}><Plus size={13} /> Шкала</button>
          <button type="button" className="voc-btn voc-btn-secondary" onClick={() => addQuestion("choice")}><Plus size={13} /> Выбор</button>
        </div>

        {error && <div style={{ color: "var(--rust)", fontSize: 13, marginBottom: 10 }}>{error}</div>}

        <button type="submit" className="voc-btn voc-btn-primary" disabled={saving}>
          {saving ? <Loader2 size={14} className="voc-spin" /> : null}
          {saving ? "Сохраняем…" : "Создать опрос"}
        </button>
      </form>

      <div className="voc-card">
        <h3 style={{ fontSize: 15, marginBottom: 12 }}>Существующие опросы</h3>
        {forms.length === 0 && <p style={{ color: "var(--ink-400)", fontSize: 13 }}>Опросов пока нет.</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {forms.map((f) => (
            <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", border: "1px solid var(--paper-100)", borderRadius: 6 }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.title}</div>
                <div style={{ fontSize: 11.5, color: "var(--ink-400)" }}>{f.response_count} ответ(ов)</div>
              </div>
              <button className="voc-btn voc-btn-ghost" onClick={() => copyLink(f.id)} title="Скопировать публичную ссылку">
                {copiedId === f.id ? <Check size={14} color="var(--moss)" /> : <Copy size={14} />}
              </button>
              <button className="voc-btn voc-btn-ghost" onClick={() => handleDelete(f.id)} title="Удалить">
                <Trash2 size={14} color="var(--rust)" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
