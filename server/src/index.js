import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";

import { authRouter } from "./routes/auth.js";
import { formsRouter } from "./routes/forms.js";
import { responsesRouter } from "./routes/responses.js";
import { insightsRouter } from "./routes/insights.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));

// Базовая защита публичных эндпоинтов от злоупотреблений (не путать с лимитом Gemini —
// это лимит на наш собственный API, чтобы форму не заспамили скриптом).
const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Слишком много запросов, попробуйте позже" },
});
app.use("/api/responses", publicLimiter);
app.use("/api/forms/public", publicLimiter);

app.use("/api/auth", authRouter);
app.use("/api/forms", formsRouter);
app.use("/api/responses", responsesRouter);
app.use("/api/insights", insightsRouter);

app.get("/api/health", (req, res) => res.json({ ok: true, time: new Date().toISOString() }));

// Централизованный обработчик ошибок — логируем и не палим внутренности наружу
app.use((err, req, res, next) => {
  console.error("[server] Необработанная ошибка:", err);
  res.status(500).json({ error: "Внутренняя ошибка сервера" });
});

app.listen(PORT, () => {
  console.log(`[server] Voice of Client API запущен на http://localhost:${PORT}`);
});
