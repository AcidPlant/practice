export default function QuestionField({ question, value, onChange }) {
  if (question.type === "scale") {
    const min = question.scale_min ?? 1;
    const max = question.scale_max ?? 5;
    const options = Array.from({ length: max - min + 1 }, (_, i) => min + i);
    return (
      <div style={{ marginBottom: 22 }}>
        <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{question.label}</label>
        <div style={{ display: "flex", gap: 8 }}>
          {options.map((n) => (
            <button
              type="button"
              key={n}
              onClick={() => onChange(n)}
              className="voc-btn"
              style={{
                width: 42,
                height: 42,
                justifyContent: "center",
                fontWeight: 700,
                background: value === n ? "var(--ink-blue)" : "var(--paper-50)",
                color: value === n ? "#fff" : "var(--ink-900)",
                border: "1px solid var(--paper-100)",
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (question.type === "choice") {
    const options = Array.isArray(question.options) ? question.options : [];
    return (
      <div style={{ marginBottom: 22 }}>
        <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{question.label}</label>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {options.map((opt) => (
            <label
              key={opt}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 9,
                padding: "9px 12px",
                border: "1px solid var(--paper-100)",
                borderRadius: 6,
                background: value === opt ? "var(--paper-50)" : "#fff",
                cursor: "pointer",
                fontSize: 13.5,
              }}
            >
              <input type="radio" name={question.id} checked={value === opt} onChange={() => onChange(opt)} />
              {opt}
            </label>
          ))}
        </div>
      </div>
    );
  }

  // text
  return (
    <div style={{ marginBottom: 22 }}>
      <label style={{ display: "block", fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{question.label}</label>
      <textarea
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        style={{ width: "100%", resize: "vertical" }}
        placeholder="Ваш ответ…"
      />
    </div>
  );
}
