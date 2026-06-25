import { Router } from "express";
import { query, withTransaction } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";
import { callGeminiWithRetry, AiConfigError } from "../ai/geminiClient.js";
import { buildInsightsPrompt, INSIGHTS_SYSTEM_PROMPT } from "../ai/prompts.js";

export const insightsRouter = Router();

/**
 * POST /api/insights/:formId/generate — запускает реальный анализ через Gemini:
 * тональность по каждому текстовому ответу, темы (хвалят/ругают), резюме, рекомендации.
 * Результат сохраняется в таблицу insights и тональность — в answers.sentiment.
 */
insightsRouter.post("/:formId/generate", requireAuth, async (req, res) => {
  const formCheck = await query("SELECT * FROM forms WHERE id = $1 AND owner_id = $2", [req.params.formId, req.user.id]);
  const form = formCheck.rows[0];
  if (!form) return res.status(404).json({ error: "Опрос не найден" });

  const questionsResult = await query(
    "SELECT id, type, label, scale_min, scale_max, options FROM questions WHERE form_id = $1 ORDER BY position",
    [req.params.formId]
  );
  form.questions = questionsResult.rows;

  const responsesResult = await query("SELECT id, created_at FROM responses WHERE form_id = $1", [req.params.formId]);
  if (responsesResult.rows.length === 0) {
    return res.status(400).json({ error: "Нет ответов для анализа" });
  }

  const responseIds = responsesResult.rows.map((r) => r.id);
  const answersResult = await query(
    "SELECT id, response_id, question_id, value_text, value_number FROM answers WHERE response_id = ANY($1::uuid[])",
    [responseIds]
  );

  const answersByResponse = {};
  for (const a of answersResult.rows) {
    if (!answersByResponse[a.response_id]) answersByResponse[a.response_id] = [];
    answersByResponse[a.response_id].push(a);
  }
  const responsesWithAnswers = responsesResult.rows.map((r) => ({ ...r, answers: answersByResponse[r.id] || [] }));

  const prompt = buildInsightsPrompt({ form, responsesWithAnswers });

  let aiResult;
  try {
    aiResult = await callGeminiWithRetry({
      systemPrompt: INSIGHTS_SYSTEM_PROMPT,
      userPrompt: prompt,
      formId: form.id,
      expectJson: true,
    });
  } catch (err) {
    if (err instanceof AiConfigError) {
      return res.status(503).json({ error: err.message, code: "AI_NOT_CONFIGURED" });
    }
    return res.status(502).json({ error: `Ошибка при обращении к ИИ: ${err.message}`, code: "AI_CALL_FAILED" });
  }

  // Подсчёт тональности: то, что вернул ИИ по текстовым ответам + нейтрально для остальных
  const sentimentByAnswerId = Object.fromEntries(
    (aiResult.perAnswerSentiment || []).map((x) => [x.answerId, x.sentiment])
  );
  const sentimentCounts = { positive: 0, neutral: 0, negative: 0 };
  for (const s of Object.values(sentimentByAnswerId)) {
    if (sentimentCounts[s] !== undefined) sentimentCounts[s]++;
  }

  const insight = await withTransaction(async (client) => {
    for (const [answerId, sentiment] of Object.entries(sentimentByAnswerId)) {
      if (!["positive", "neutral", "negative"].includes(sentiment)) continue;
      await client.query("UPDATE answers SET sentiment = $1 WHERE id = $2", [sentiment, answerId]);
    }

    const insertResult = await client.query(
      `INSERT INTO insights (form_id, responses_count, top_positive, top_negative, summary, recommendations, sentiment_counts)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [
        form.id,
        responsesWithAnswers.length,
        JSON.stringify(aiResult.topPositive || []),
        JSON.stringify(aiResult.topNegative || []),
        aiResult.summary || "",
        JSON.stringify(aiResult.recommendations || []),
        JSON.stringify(sentimentCounts),
      ]
    );
    return insertResult.rows[0];
  });

  res.json({ insight });
});

/**
 * GET /api/insights/:formId/latest — последняя сохранённая сводка по опросу.
 */
insightsRouter.get("/:formId/latest", requireAuth, async (req, res) => {
  const formCheck = await query("SELECT id FROM forms WHERE id = $1 AND owner_id = $2", [req.params.formId, req.user.id]);
  if (!formCheck.rows[0]) return res.status(404).json({ error: "Опрос не найден" });

  const result = await query(
    "SELECT * FROM insights WHERE form_id = $1 ORDER BY created_at DESC LIMIT 1",
    [req.params.formId]
  );
  res.json({ insight: result.rows[0] || null });
});

/**
 * GET /api/insights/:formId/export.md — экспорт последней сводки в Markdown (бонус сверх ТЗ, как в артефакт-версии).
 */
insightsRouter.get("/:formId/export.md", requireAuth, async (req, res) => {
  const formCheck = await query("SELECT id, title FROM forms WHERE id = $1 AND owner_id = $2", [req.params.formId, req.user.id]);
  const form = formCheck.rows[0];
  if (!form) return res.status(404).json({ error: "Опрос не найден" });

  const result = await query("SELECT * FROM insights WHERE form_id = $1 ORDER BY created_at DESC LIMIT 1", [req.params.formId]);
  const insight = result.rows[0];
  if (!insight) return res.status(404).json({ error: "Сводка ещё не сгенерирована" });

  const md = `# ИИ-сводка: ${form.title}

Сгенерировано: ${new Date(insight.created_at).toLocaleString("ru-RU")}
Учтено ответов: ${insight.responses_count}

## Тональность
- Позитив: ${insight.sentiment_counts.positive || 0}
- Нейтрально: ${insight.sentiment_counts.neutral || 0}
- Негатив: ${insight.sentiment_counts.negative || 0}

## Что хвалят
${(insight.top_positive || []).map((t) => `- ${t}`).join("\n") || "—"}

## Что критикуют
${(insight.top_negative || []).map((t) => `- ${t}`).join("\n") || "—"}

## Резюме
${insight.summary}

## Рекомендации
${(insight.recommendations || []).map((r, i) => `${i + 1}. ${r}`).join("\n")}
`;

  res.setHeader("Content-Type", "text/markdown; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="insights_${form.id}.md"`);
  res.send(md);
});

/**
 * GET /api/insights/ai-log — журнал обращений к ИИ-API (для админ-панели).
 */
insightsRouter.get("/ai-log/all", requireAuth, async (req, res) => {
  const result = await query("SELECT * FROM ai_call_log ORDER BY created_at DESC LIMIT 50");
  res.json({ log: result.rows });
});
