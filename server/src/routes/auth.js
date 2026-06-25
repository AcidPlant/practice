import { Router } from "express";
import bcrypt from "bcryptjs";
import { query } from "../db/pool.js";
import { createSession, destroySession, requireAuth } from "../middleware/auth.js";

export const authRouter = Router();

/**
 * POST /api/auth/login
 * Настоящая серверная проверка: bcrypt.compare против хеша в БД,
 * затем создаётся сессия в таблице sessions. Пароль в открытом виде
 * никогда не покидает этот обработчик и не хранится нигде.
 */
authRouter.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Укажите email и пароль" });
  }

  const result = await query("SELECT id, email, password_hash, display_name FROM users WHERE email = $1", [email]);
  const user = result.rows[0];

  // Намеренно одинаковое сообщение об ошибке для "нет такого email" и "неверный пароль",
  // чтобы не давать злоумышленнику возможность перебором узнавать существующие email.
  if (!user) {
    return res.status(401).json({ error: "Неверный email или пароль" });
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    return res.status(401).json({ error: "Неверный email или пароль" });
  }

  const { token, expiresAt } = await createSession(user.id);
  res.json({
    token,
    expiresAt,
    user: { id: user.id, email: user.email, displayName: user.display_name },
  });
});

authRouter.post("/logout", requireAuth, async (req, res) => {
  await destroySession(req.sessionToken);
  res.json({ ok: true });
});

authRouter.get("/me", requireAuth, async (req, res) => {
  res.json({ user: req.user });
});
