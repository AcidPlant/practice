/**
 * Промпты для ИИ-анализа. Структура повторяет логику из артефакт-версии
 * (buildInsightsPrompt / INSIGHTS_SYSTEM_PROMPT), но выполняется на сервере,
 * а не в браузере — ключ Gemini никогда не попадает в клиентский код.
 */

export const INSIGHTS_SYSTEM_PROMPT = `Ты — аналитик клиентской обратной связи. Тебе дают набор ответов на опрос
(вопросы со шкалой, выбором варианта и открытые текстовые ответы). Твоя задача:

1. Определить тональность КАЖДОГО текстового ответа: positive, neutral или negative.
2. Выделить 3-6 тем, которые реально хвалят клиенты (строго на основе текста ответов, ничего не выдумывать).
3. Выделить 3-6 тем, которые реально критикуют клиенты (строго на основе текста ответов).
4. Написать краткое управленческое резюме (3-5 предложений) о состоянии клиентского опыта.
5. Дать 3-5 конкретных практических рекомендаций для бизнеса.

КРИТИЧЕСКИ ВАЖНО: темы и резюме должны отражать только то, что реально написано в ответах.
Не придумывай темы, которых нет в данных. Если данных мало — дай менее уверенный, но честный вывод.

Ответь СТРОГО в формате JSON, без markdown-обрамления, по схеме:
{
  "perAnswerSentiment": [{"answerId": "...", "sentiment": "positive|neutral|negative"}],
  "topPositive": ["тема 1", "тема 2"],
  "topNegative": ["тема 1", "тема 2"],
  "summary": "текст резюме",
  "recommendations": ["рекомендация 1", "рекомендация 2"]
}`;

export function buildInsightsPrompt({ form, responsesWithAnswers }) {
  const questionsDesc = form.questions
    .map((q) => `- [${q.id}] (${q.type}) ${q.label}`)
    .join("\n");

  const textAnswers = [];
  const scaleSummary = [];
  const choiceSummary = {};

  for (const r of responsesWithAnswers) {
    for (const a of r.answers) {
      const q = form.questions.find((q) => q.id === a.question_id);
      if (!q) continue;
      if (q.type === "text" && a.value_text && a.value_text.trim() && a.value_text.trim() !== "—") {
        textAnswers.push({ answerId: a.id, questionLabel: q.label, text: a.value_text.trim() });
      }
      if (q.type === "scale" && a.value_number != null) {
        scaleSummary.push(Number(a.value_number));
      }
      if (q.type === "choice" && a.value_text) {
        choiceSummary[a.value_text] = (choiceSummary[a.value_text] || 0) + 1;
      }
    }
  }

  const avgScale = scaleSummary.length
    ? (scaleSummary.reduce((s, v) => s + v, 0) / scaleSummary.length).toFixed(2)
    : "н/д";

  const textAnswersBlock = textAnswers
    .map((t) => `[${t.answerId}] (${t.questionLabel}): "${t.text}"`)
    .join("\n");

  return `Опрос: "${form.title}"
Описание: ${form.description || "—"}
Всего ответов в выборке: ${responsesWithAnswers.length}
Вопросы:
${questionsDesc}

Средняя оценка по шкале: ${avgScale}
Распределение по вариантам выбора: ${JSON.stringify(choiceSummary)}

Текстовые ответы (каждый помечен своим answerId — используй его в perAnswerSentiment):
${textAnswersBlock || "(текстовых ответов нет)"}

Проанализируй данные выше согласно инструкции в системном промпте.`;
}
