import { query } from "../db/pool.js";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MAX_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [2000, 4000]; // задержки перед 2-й и 3-й попыткой, как в ТЗ

function endpointUrl() {
  return `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
}

async function logAiCall({ formId, status, httpStatus, attempt, durationMs, errorMessage }) {
  try {
    await query(
      `INSERT INTO ai_call_log (form_id, endpoint, status, http_status, attempt, duration_ms, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [formId || null, `gemini:${GEMINI_MODEL}`, status, httpStatus || null, attempt, durationMs || null, errorMessage || null]
    );
  } catch (e) {
    // Логирование не должно ронять основной запрос
    console.error("[ai] Не удалось записать журнал обращения к ИИ:", e.message);
  }
}

/**
 * Вызывает Gemini API с обработкой лимита 429: до MAX_ATTEMPTS попыток
 * с задержками RETRY_DELAYS_MS между ними. Каждая попытка (успех/429/ошибка)
 * пишется в ai_call_log.
 */
export async function callGeminiWithRetry({ systemPrompt, userPrompt, formId, expectJson = true }) {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === "your_gemini_api_key_here") {
    throw new AiConfigError(
      "GEMINI_API_KEY не задан. Получите бесплатный ключ на https://aistudio.google.com/app/apikey и впишите в server/.env"
    );
  }

  const body = {
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    systemInstruction: { parts: [{ text: systemPrompt }] },
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: 2048,
      ...(expectJson ? { responseMimeType: "application/json" } : {}),
    },
  };

  let lastError;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const start = Date.now();
    try {
      const resp = await fetch(endpointUrl(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const durationMs = Date.now() - start;

      if (resp.status === 429) {
        await logAiCall({ formId, status: "rate_limited", httpStatus: 429, attempt, durationMs });
        lastError = new Error("Превышен лимит запросов к Gemini (429)");
        if (attempt < MAX_ATTEMPTS) {
          await sleep(RETRY_DELAYS_MS[attempt - 1]);
          continue;
        }
        throw lastError;
      }

      if (!resp.ok) {
        const errText = await resp.text().catch(() => "");
        await logAiCall({ formId, status: "error", httpStatus: resp.status, attempt, durationMs, errorMessage: errText.slice(0, 500) });
        throw new Error(`Gemini API вернул ошибку ${resp.status}: ${errText.slice(0, 200)}`);
      }

      const data = await resp.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";

      await logAiCall({ formId, status: "success", httpStatus: 200, attempt, durationMs });

      if (expectJson) {
        return parseJsonLoose(text);
      }
      return text;
    } catch (err) {
      if (err instanceof AiConfigError) throw err;
      lastError = err;
      const durationMs = Date.now() - start;
      if (attempt === MAX_ATTEMPTS) {
        await logAiCall({ formId, status: "error", attempt, durationMs, errorMessage: String(err.message).slice(0, 500) });
        throw err;
      }
      // сетевая ошибка на промежуточной попытке — тоже логируем и пробуем снова
      await logAiCall({ formId, status: "error", attempt, durationMs, errorMessage: String(err.message).slice(0, 500) });
      await sleep(RETRY_DELAYS_MS[attempt - 1] || 2000);
    }
  }

  throw lastError || new Error("Не удалось получить ответ от Gemini после нескольких попыток");
}

export class AiConfigError extends Error {}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonLoose(text) {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/```\s*$/i, "");
  try {
    return JSON.parse(cleaned);
  } catch (e) {
    throw new Error(`Gemini вернул невалидный JSON: ${cleaned.slice(0, 200)}`);
  }
}
