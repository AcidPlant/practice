import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { api, ApiError } from "../api/client.js";
import QuestionField from "../components/QuestionField.jsx";

export default function RespondPage() {
  const { formId } = useParams();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [values, setValues] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { form } = await api.getPublicForm(formId);
        setForm(form);
      } catch (err) {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [formId]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);

    const unanswered = form.questions.filter((q) => values[q.id] === undefined || values[q.id] === "");
    if (unanswered.length > 0) {
      setError("Пожалуйста, ответьте на все вопросы перед отправкой.");
      return;
    }

    setSubmitting(true);
    try {
      const answers = form.questions.map((q) => ({ questionId: q.id, value: values[q.id] }));
      await api.submitResponse(form.id, answers);
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось отправить ответ. Попробуйте ещё раз.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <CenteredShell>
        <Loader2 className="voc-spin" size={20} color="var(--ink-400)" />
      </CenteredShell>
    );
  }

  if (notFound) {
    return (
      <CenteredShell>
        <div className="voc-empty">
          <AlertCircle size={28} color="var(--rust)" style={{ marginBottom: 10 }} />
          <p>Опрос не найден — возможно, ссылка устарела или опрос закрыт.</p>
        </div>
      </CenteredShell>
    );
  }

  if (submitted) {
    return (
      <CenteredShell>
        <div className="voc-empty">
          <CheckCircle2 size={28} color="var(--moss)" style={{ marginBottom: 10 }} />
          <p style={{ color: "var(--ink-900)", fontWeight: 600 }}>Спасибо! Ваш ответ записан.</p>
        </div>
      </CenteredShell>
    );
  }

  return (
    <CenteredShell>
      <div className="voc-card" style={{ width: "100%", maxWidth: 560 }}>
        <h1 style={{ fontSize: 21, marginBottom: 6 }}>{form.title}</h1>
        {form.description && <p style={{ color: "var(--ink-600)", fontSize: 13.5, marginBottom: 24 }}>{form.description}</p>}

        <form onSubmit={handleSubmit}>
          {form.questions.map((q) => (
            <QuestionField
              key={q.id}
              question={q}
              value={values[q.id]}
              onChange={(val) => setValues((v) => ({ ...v, [q.id]: val }))}
            />
          ))}

          {error && <div style={{ color: "var(--rust)", fontSize: 13, marginBottom: 12 }}>{error}</div>}

          <button type="submit" className="voc-btn voc-btn-primary" disabled={submitting} style={{ width: "100%", justifyContent: "center" }}>
            {submitting ? <Loader2 size={14} className="voc-spin" /> : null}
            {submitting ? "Отправляем…" : "Отправить ответ"}
          </button>
        </form>
      </div>
    </CenteredShell>
  );
}

function CenteredShell({ children }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "var(--paper-0)" }}>
      {children}
    </div>
  );
}
