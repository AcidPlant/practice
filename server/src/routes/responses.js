import { Router } from "express";
import { query, withTransaction } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";

export const responsesRouter = Router();

/**
 * POST /api/responses — публичная отправка ответа на опрос, БЕЗ авторизации
 * (как и требует ТЗ: "респондентам логин не нужен"). Принимает formId и
 * массив {questionId, value}.
 */
responsesRouter.post("/", async (req, res) => {
  const { formId, answers } = req.body || {};
  if (!formId || !Array.isArray(answers) || answers.length === 0) {
    return res.status(400).json({ error: "Некорректные данные ответа" });
  }

  const formResult = await query("SELECT id, is_published FROM forms WHERE id = $1", [formId]);
  const form = formResult.rows[0];
  if (!form || !form.is_published) {
    return res.status(404).json({ error: "Опрос не найден или закрыт" });
  }

  const questionsResult = await query("SELECT id, type, scale_min, scale_max FROM questions WHERE form_id = $1", [formId]);
  const questionsById = Object.fromEntries(questionsResult.rows.map((q) => [q.id, q]));

  // Базовая серверная валидация — не доверяем тому, что прислал клиент
  for (const a of answers) {
    const q = questionsById[a.questionId];
    if (!q) return res.status(400).json({ error: `Неизвестный вопрос: ${a.questionId}` });
    if (q.type === "scale") {
      const num = Number(a.value);
      if (Number.isNaN(num) || num < q.scale_min || num > q.scale_max) {
        return res.status(400).json({ error: "Значение шкалы вне допустимого диапазона" });
      }
    }
  }

  const respondentMeta = {
    userAgent: (req.headers["user-agent"] || "").slice(0, 200),
  };

  const responseId = await withTransaction(async (client) => {
    const respResult = await client.query(
      "INSERT INTO responses (form_id, respondent_meta) VALUES ($1, $2) RETURNING id",
      [formId, JSON.stringify(respondentMeta)]
    );
    const newResponseId = respResult.rows[0].id;

    for (const a of answers) {
      const q = questionsById[a.questionId];
      const isNumeric = q.type === "scale";
      await client.query(
        `INSERT INTO answers (response_id, question_id, value_text, value_number)
         VALUES ($1, $2, $3, $4)`,
        [
          newResponseId,
          a.questionId,
          isNumeric ? null : String(a.value ?? "").slice(0, 5000),
          isNumeric ? Number(a.value) : null,
        ]
      );
    }
    return newResponseId;
  });

  res.status(201).json({ ok: true, responseId });
});

/**
 * GET /api/responses/:formId — все ответы по форме с разбивкой по вопросам.
 * Требует авторизации — это уже агрегированные клиентские данные, не публичная информация.
 */
responsesRouter.get("/:formId", requireAuth, async (req, res) => {
  const formCheck = await query("SELECT id FROM forms WHERE id = $1 AND owner_id = $2", [req.params.formId, req.user.id]);
  if (!formCheck.rows[0]) return res.status(404).json({ error: "Опрос не найден" });

  const responsesResult = await query(
    "SELECT id, created_at FROM responses WHERE form_id = $1 ORDER BY created_at ASC",
    [req.params.formId]
  );
  const responseIds = responsesResult.rows.map((r) => r.id);

  let answersByResponse = {};
  if (responseIds.length > 0) {
    const answersResult = await query(
      `SELECT id, response_id, question_id, value_text, value_number, sentiment
       FROM answers WHERE response_id = ANY($1::uuid[])`,
      [responseIds]
    );
    for (const a of answersResult.rows) {
      if (!answersByResponse[a.response_id]) answersByResponse[a.response_id] = [];
      answersByResponse[a.response_id].push(a);
    }
  }

  const responses = responsesResult.rows.map((r) => ({
    ...r,
    answers: answersByResponse[r.id] || [],
  }));

  res.json({ responses });
});

/**
 * GET /api/responses/:formId/export.csv — экспорт сырых ответов в CSV.
 * UTF-8 BOM в начале файла — чтобы кириллица корректно открывалась в Excel
 * (тот же приём, что и в артефакт-версии).
 */
responsesRouter.get("/:formId/export.csv", requireAuth, async (req, res) => {
  const formCheck = await query("SELECT id, title FROM forms WHERE id = $1 AND owner_id = $2", [req.params.formId, req.user.id]);
  const form = formCheck.rows[0];
  if (!form) return res.status(404).json({ error: "Опрос не найден" });

  const questionsResult = await query("SELECT id, label, position FROM questions WHERE form_id = $1 ORDER BY position", [req.params.formId]);
  const questions = questionsResult.rows;

  const responsesResult = await query("SELECT id, created_at FROM responses WHERE form_id = $1 ORDER BY created_at", [req.params.formId]);
  const answersResult = await query(
    `SELECT a.response_id, a.question_id, a.value_text, a.value_number
     FROM answers a JOIN responses r ON r.id = a.response_id
     WHERE r.form_id = $1`,
    [req.params.formId]
  );

  const answersByResponse = {};
  for (const a of answersResult.rows) {
    if (!answersByResponse[a.response_id]) answersByResponse[a.response_id] = {};
    answersByResponse[a.response_id][a.question_id] = a.value_number ?? a.value_text ?? "";
  }

  const header = ["Дата", ...questions.map((q) => q.label)];
  const escapeCsv = (val) => `"${String(val).replace(/"/g, '""')}"`;
  const lines = [header.map(escapeCsv).join(";")];

  for (const r of responsesResult.rows) {
    const row = [new Date(r.created_at).toLocaleString("ru-RU"), ...questions.map((q) => answersByResponse[r.id]?.[q.id] ?? "")];
    lines.push(row.map(escapeCsv).join(";"));
  }

  const csv = "\uFEFF" + lines.join("\r\n"); // BOM для Excel
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${form.title.replace(/[^a-zA-Zа-яА-Я0-9]/g, "_")}.csv"`);
  res.send(csv);
});
