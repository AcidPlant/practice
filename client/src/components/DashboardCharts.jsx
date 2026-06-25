import { PieChart, Pie, Cell, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

const SENTIMENT_COLORS = { positive: "#5c7a52", neutral: "#c08a2e", negative: "#a85d3f" };
const SENTIMENT_LABELS_RU = { positive: "Позитив", neutral: "Нейтрально", negative: "Негатив" };

export function SentimentPie({ counts }) {
  const data = Object.entries(counts || {})
    .filter(([, v]) => v > 0)
    .map(([k, v]) => ({ name: SENTIMENT_LABELS_RU[k] || k, value: v, key: k }));

  if (data.length === 0) {
    return <EmptyChart text="Тональность появится после генерации ИИ-сводки" />;
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
          {data.map((d) => (
            <Cell key={d.key} fill={SENTIMENT_COLORS[d.key] || "#999"} />
          ))}
        </Pie>
        <Tooltip />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  );
}

export function ResponsesOverTime({ responses }) {
  if (!responses || responses.length === 0) {
    return <EmptyChart text="Пока нет ответов" />;
  }
  const byDay = {};
  for (const r of responses) {
    const day = new Date(r.created_at).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" });
    byDay[day] = (byDay[day] || 0) + 1;
  }
  const data = Object.entries(byDay).map(([day, count]) => ({ day, count }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-100)" />
        <XAxis dataKey="day" fontSize={11} stroke="var(--ink-400)" />
        <YAxis fontSize={11} stroke="var(--ink-400)" allowDecimals={false} />
        <Tooltip />
        <Line type="monotone" dataKey="count" stroke="var(--ink-blue)" strokeWidth={2} dot={{ r: 3 }} name="Ответов" />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ScaleAverageBar({ responses, questions }) {
  const scaleQuestions = (questions || []).filter((q) => q.type === "scale");
  if (scaleQuestions.length === 0 || !responses || responses.length === 0) {
    return <EmptyChart text="Нет вопросов со шкалой" />;
  }

  const data = scaleQuestions.map((q) => {
    const values = responses.flatMap((r) => r.answers.filter((a) => a.question_id === q.id && a.value_number != null).map((a) => Number(a.value_number)));
    const avg = values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
    return { name: q.label.length > 28 ? q.label.slice(0, 26) + "…" : q.label, average: Number(avg.toFixed(2)) };
  });

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-100)" />
        <XAxis dataKey="name" fontSize={11} stroke="var(--ink-400)" />
        <YAxis fontSize={11} stroke="var(--ink-400)" />
        <Tooltip />
        <Bar dataKey="average" fill="var(--ink-blue)" radius={[4, 4, 0, 0]} name="Средняя оценка" />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ChoiceDistributionBar({ responses, questions }) {
  const choiceQuestions = (questions || []).filter((q) => q.type === "choice");
  if (choiceQuestions.length === 0 || !responses || responses.length === 0) {
    return <EmptyChart text="Нет вопросов с выбором варианта" />;
  }
  const q = choiceQuestions[0];
  const counts = {};
  for (const r of responses) {
    const a = r.answers.find((a) => a.question_id === q.id);
    if (a?.value_text) counts[a.value_text] = (counts[a.value_text] || 0) + 1;
  }
  const data = Object.entries(counts).map(([name, count]) => ({ name, count }));

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical">
        <CartesianGrid strokeDasharray="3 3" stroke="var(--paper-100)" />
        <XAxis type="number" fontSize={11} stroke="var(--ink-400)" allowDecimals={false} />
        <YAxis type="category" dataKey="name" fontSize={11} stroke="var(--ink-400)" width={120} />
        <Tooltip />
        <Bar dataKey="count" fill="var(--gold)" radius={[0, 4, 4, 0]} name="Ответов" />
      </BarChart>
    </ResponsiveContainer>
  );
}

function EmptyChart({ text }) {
  return (
    <div style={{ height: 220, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink-400)", fontSize: 13 }}>
      {text}
    </div>
  );
}
