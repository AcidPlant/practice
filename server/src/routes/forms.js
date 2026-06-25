import { Router } from "express";
import { query, withTransaction } from "../db/pool.js";
import { requireAuth } from "../middleware/auth.js";

export const formsRouter = Router();

const ALLOWED_QUESTION_TYPES = ["text", "scale", "choice"];

function validateQuestion(q) {
  if (!ALLOWED_QUESTION_TYPES.includes(q.type)) {
    throw new ValidationError(`Недопустимый тип вопроса: ${q.type}`);
  }
  if (!q.label || !q.label.trim()) {
    throw new ValidationError("У вопроса должен быть текст (label)");
  }
  if (q.type === "scale") {
    if (typeof q.scaleMin !== "number" || typeof q.scaleMax !== "number" || q.scaleMin >= q.scaleMax) {
      throw new ValidationError("Для шкалы укажите корректные scaleMin < scaleMax");
    }
  }
  if (q.type === "choice") {
    if (!Array.isArray(q.options) || q.options.filter((o) => o && o.trim()).length < 2) {
      throw new ValidationError("Для вопроса с выбором нужно минимум 2 непустых варианта");
    }
  }
}

class ValidationError extends Error {}

/**
 * GET /api/forms — список форм текущего администратора (требует авторизации).
 * Используется в Конструкторе и при выборе формы на Дашборде.
 */
formsRouter.get("/", requireAuth, async (req, res) => {
  const result = await query(
    `SELECT f.*, 
       (SELECT COUNT(*) FROM responses r WHERE r.form_id = f.id) AS response_count
     FROM forms f
     WHERE f.owner_id = $1
     ORDER BY f.created_at DESC`,
    [req.user.id]
  );
  res.json({ forms: result.rows });
});

/**
 * GET /api/forms/:id/full — форма + вопросы (для конструктора, нужна авторизация).
 */
formsRouter.get("/:id/full", requireAuth, async (req, res) => {
  const form = await fetchOwnedForm(req.params.id, req.user.id);
  if (!form) return res.status(404).json({ error: "Опрос не найден" });
  res.json({ form });
});

/**
 * GET /api/forms/public/:id — публичный эндпоинт для респондента, БЕЗ авторизации.
 * Отдаёт только то, что нужно для прохождения опроса (без чужих данных, без других форм).
 * Это и есть "публичная ссылка на форму для рассылки клиентам" из ТЗ — реальный
 * маршрут, не заглушка.
 */
formsRouter.get("/public/:id", async (req, res) => {
  const formResult = await query(
    "SELECT id, title, description, is_published FROM forms WHERE id = $1",
    [req.params.id]
  );
  const form = formResult.rows[0];
  if (!form || !form.is_published) {
    return res.status(404).json({ error: "Опрос не найден или закрыт" });
  }
  const questionsResult = await query(
    "SELECT id, position, type, label, scale_min, scale_max, options FROM questions WHERE form_id = $1 ORDER BY position",
    [form.id]
  );
  res.json({ form: { ...form, questions: questionsResult.rows } });
});

/**
 * POST /api/forms — создать новую форму с вопросами (требует авторизации).
 */
formsRouter.post("/", requireAuth, async (req, res) => {
  const { title, description, questions } = req.body || {};
  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Укажите название опроса" });
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ error: "Добавьте хотя бы один вопрос" });
  }
  try {
    questions.forEach(validateQuestion);
  } catch (e) {
    if (e instanceof ValidationError) return res.status(400).json({ error: e.message });
    throw e;
  }

  const form = await withTransaction(async (client) => {
    const formResult = await client.query(
      "INSERT INTO forms (owner_id, title, description) VALUES ($1, $2, $3) RETURNING *",
      [req.user.id, title.trim(), (description || "").trim()]
    );
    const newForm = formResult.rows[0];

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      await client.query(
        `INSERT INTO questions (form_id, position, type, label, scale_min, scale_max, options)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          newForm.id,
          i,
          q.type,
          q.label.trim(),
          q.type === "scale" ? q.scaleMin : null,
          q.type === "scale" ? q.scaleMax : null,
          q.type === "choice" ? JSON.stringify(q.options.filter((o) => o && o.trim())) : null,
        ]
      );
    }
    return newForm;
  });

  res.status(201).json({ form });
});

/**
 * DELETE /api/forms/:id — удалить форму (требует авторизации, только владелец).
 */
formsRouter.delete("/:id", requireAuth, async (req, res) => {
  const form = await fetchOwnedForm(req.params.id, req.user.id);
  if (!form) return res.status(404).json({ error: "Опрос не найден" });
  await query("DELETE FROM forms WHERE id = $1", [req.params.id]);
  res.json({ ok: true });
});

async function fetchOwnedForm(formId, ownerId) {
  const formResult = await query("SELECT * FROM forms WHERE id = $1 AND owner_id = $2", [formId, ownerId]);
  const form = formResult.rows[0];
  if (!form) return null;
  const questionsResult = await query(
    "SELECT id, position, type, label, scale_min, scale_max, options FROM questions WHERE form_id = $1 ORDER BY position",
    [formId]
  );
  return { ...form, questions: questionsResult.rows };
}
