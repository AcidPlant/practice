import { randomBytes } from "crypto";
import { query } from "../db/pool.js";

const TTL_HOURS = Number(process.env.SESSION_TTL_HOURS || 24);

/**
 * Создаёт новую серверную сессию и возвращает токен.
 * Токен хранится в таблице sessions (БД), а не просто проверяется на клиенте —
 * это и есть настоящая авторизация, в отличие от клиентского гейта в демо-артефакте.
 */
export async function createSession(userId) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + TTL_HOURS * 3600 * 1000);
  await query(
    "INSERT INTO sessions (token, user_id, expires_at) VALUES ($1, $2, $3)",
    [token, userId, expiresAt]
  );
  return { token, expiresAt };
}

export async function destroySession(token) {
  await query("DELETE FROM sessions WHERE token = $1", [token]);
}

/**
 * Express middleware: проверяет Bearer-токен против таблицы sessions в БД.
 * Если сессия не найдена или истекла — 401, дальше запрос не идёт.
 * req.user заполняется реальными данными пользователя из БД (не из тела запроса).
 */
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ error: "Требуется авторизация" });
  }

  const result = await query(
    `SELECT s.token, s.expires_at, u.id AS user_id, u.email, u.display_name
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token = $1`,
    [token]
  );

  const session = result.rows[0];
  if (!session) {
    return res.status(401).json({ error: "Сессия не найдена или уже завершена" });
  }
  if (new Date(session.expires_at) < new Date()) {
    await destroySession(token);
    return res.status(401).json({ error: "Сессия истекла, войдите заново" });
  }

  req.user = { id: session.user_id, email: session.email, displayName: session.display_name };
  req.sessionToken = token;
  next();
}
