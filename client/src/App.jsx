import { useEffect, useState, useCallback } from "react";
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { BarChart3, Plus, LogOut, Loader2, Check } from "lucide-react";
import { AuthProvider, useAuth } from "./hooks/useAuth.jsx";
import { useToast } from "./hooks/useToast.js";
import { api, ApiError } from "./api/client.js";
import LoginPage from "./pages/LoginPage.jsx";
import RespondPage from "./pages/RespondPage.jsx";
import DashboardPage from "./components/DashboardPage.jsx";
import BuilderPage from "./components/BuilderPage.jsx";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/survey/:formId" element={<RespondPage />} />
        <Route path="/*" element={<AdminShell />} />
      </Routes>
    </AuthProvider>
  );
}

function AdminShell() {
  const { user, loading, logout, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast, showToast } = useToast();

  const [forms, setForms] = useState([]);
  const [activeFormId, setActiveFormId] = useState(null);
  const [formsLoading, setFormsLoading] = useState(true);

  const loadForms = useCallback(async () => {
    if (!isAuthenticated) return;
    setFormsLoading(true);
    try {
      const { forms } = await api.listForms();
      setForms(forms);
      setActiveFormId((prev) => (prev && forms.some((f) => f.id === prev) ? prev : forms[0]?.id || null));
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "Не удалось загрузить опросы");
    } finally {
      setFormsLoading(false);
    }
  }, [isAuthenticated, showToast]);

  useEffect(() => { loadForms(); }, [loadForms]);

  if (loading) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Loader2 className="voc-spin" size={20} color="var(--ink-400)" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="voc-shell">
      <header className="voc-topbar">
        <div>
          <div className="voc-brand">NUSA · ТЗ №3</div>
          <div className="voc-title">Голос клиента</div>
        </div>
        <nav className="voc-nav">
          <Link to="/dashboard" className={`voc-nav-link ${location.pathname.startsWith("/dashboard") ? "active" : ""}`}>
            <BarChart3 size={15} /> Дашборд
          </Link>
          <Link to="/builder" className={`voc-nav-link ${location.pathname.startsWith("/builder") ? "active" : ""}`}>
            <Plus size={15} /> Конструктор
          </Link>
        </nav>
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12.5, color: "var(--ink-600)" }}>{user?.email}</span>
          <button className="voc-btn voc-btn-ghost" onClick={async () => { await logout(); navigate("/login"); }}>
            <LogOut size={14} /> Выйти
          </button>
        </div>
      </header>

      <main className="voc-main">
        {formsLoading ? (
          <div style={{ padding: 60, textAlign: "center" }}><Loader2 className="voc-spin" size={20} color="var(--ink-400)" /></div>
        ) : (
          <Routes>
            <Route path="/dashboard" element={<DashboardPage forms={forms} activeFormId={activeFormId} setActiveFormId={setActiveFormId} showToast={showToast} />} />
            <Route path="/builder" element={<BuilderPage forms={forms} onCreated={loadForms} showToast={showToast} />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        )}
      </main>

      {toast && (
        <div className="voc-toast"><Check size={14} /> {toast}</div>
      )}
    </div>
  );
}
