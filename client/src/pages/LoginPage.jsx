import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Lock, Loader2 } from "lucide-react";
import { useAuth } from "../hooks/useAuth.jsx";
import { ApiError } from "../api/client.js";

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@example.com");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email, password);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось войти");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--paper-0)" }}>
      <form onSubmit={handleSubmit} className="voc-card" style={{ width: 360 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <Lock size={18} color="var(--ink-blue)" />
          <h1 style={{ fontSize: 20 }}>Вход для администратора</h1>
        </div>
        <p style={{ color: "var(--ink-400)", fontSize: 13, marginTop: 6, marginBottom: 20 }}>
          Голос клиента · ТЗ №3 — AI-аналитика обратной связи
        </p>

        <label style={{ display: "block", fontSize: 12.5, color: "var(--ink-600)", marginBottom: 5 }}>Email</label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          style={{ width: "100%", marginBottom: 14 }}
          required
        />

        <label style={{ display: "block", fontSize: 12.5, color: "var(--ink-600)", marginBottom: 5 }}>Пароль</label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={{ width: "100%", marginBottom: 6 }}
          placeholder="demo1234 (после npm run seed)"
          required
        />

        {error && (
          <div style={{ color: "var(--rust)", fontSize: 12.5, marginTop: 8 }}>{error}</div>
        )}

        <button type="submit" className="voc-btn voc-btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 16 }} disabled={loading}>
          {loading ? <Loader2 size={14} className="voc-spin" /> : null}
          {loading ? "Проверяем…" : "Войти"}
        </button>

        <p style={{ fontSize: 11.5, color: "var(--ink-400)", marginTop: 14, lineHeight: 1.5 }}>
          Проверка пароля выполняется на сервере (bcrypt-хеш в PostgreSQL), сессия хранится
          в таблице <code>sessions</code> — это не клиентская заглушка.
        </p>
      </form>
    </div>
  );
}
