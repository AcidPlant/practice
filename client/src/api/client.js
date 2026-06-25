const TOKEN_STORAGE_KEY = "voc_session_token";

export function getToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}
export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

async function request(path, { method = "GET", body, isPublic = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  const token = getToken();
  if (token && !isPublic) headers.Authorization = `Bearer ${token}`;

  const resp = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (resp.status === 401) {
    setToken(null);
  }

  const contentType = resp.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    if (!resp.ok) throw new ApiError(`Ошибка сервера (${resp.status})`, resp.status);
    return resp;
  }

  const data = await resp.json();
  if (!resp.ok) {
    throw new ApiError(data.error || `Ошибка сервера (${resp.status})`, resp.status, data.code);
  }
  return data;
}

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const api = {
  login: (email, password) => request("/auth/login", { method: "POST", body: { email, password }, isPublic: true }),
  logout: () => request("/auth/logout", { method: "POST" }),
  me: () => request("/auth/me"),

  listForms: () => request("/forms"),
  getFormFull: (id) => request(`/forms/${id}/full`),
  getPublicForm: (id) => request(`/forms/public/${id}`, { isPublic: true }),
  createForm: (payload) => request("/forms", { method: "POST", body: payload }),
  deleteForm: (id) => request(`/forms/${id}`, { method: "DELETE" }),

  submitResponse: (formId, answers) =>
    request("/responses", { method: "POST", body: { formId, answers }, isPublic: true }),
  getResponses: (formId) => request(`/responses/${formId}`),
  exportCsvUrl: (formId) => `/api/responses/${formId}/export.csv`,

  generateInsights: (formId) => request(`/insights/${formId}/generate`, { method: "POST" }),
  getLatestInsight: (formId) => request(`/insights/${formId}/latest`),
  exportInsightsMdUrl: (formId) => `/api/insights/${formId}/export.md`,
  getAiLog: () => request("/insights/ai-log/all"),
};
