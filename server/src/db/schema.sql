-- Voice of Client (ТЗ №3) — схема базы данных
-- Применяется автоматически Docker'ом при первом старте контейнера Postgres
-- (docker-entrypoint-initdb.d). При ручном запуске: psql -f schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- для gen_random_uuid()

-- ===================== Пользователи (администраторы) =====================
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email         TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,           -- bcrypt
  display_name  TEXT NOT NULL DEFAULT 'Администратор',
  role          TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ===================== Опросы (формы) =====================
CREATE TABLE IF NOT EXISTS forms (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_forms_owner ON forms(owner_id);

-- ===================== Вопросы формы =====================
CREATE TABLE IF NOT EXISTS questions (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id     UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  position    INTEGER NOT NULL,
  type        TEXT NOT NULL CHECK (type IN ('text', 'scale', 'choice')),
  label       TEXT NOT NULL,
  scale_min   INTEGER,                  -- для type = 'scale'
  scale_max   INTEGER,                  -- для type = 'scale'
  options     JSONB,                    -- для type = 'choice', массив строк
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_questions_form ON questions(form_id, position);

-- ===================== Ответы респондентов =====================
CREATE TABLE IF NOT EXISTS responses (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id     UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  respondent_meta JSONB NOT NULL DEFAULT '{}'::jsonb, -- user-agent, ip-хэш и т.п. (без ПДн)
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_responses_form ON responses(form_id, created_at);

-- Отдельные значения ответов по каждому вопросу (нормализовано для удобной агрегации)
CREATE TABLE IF NOT EXISTS answers (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id   UUID NOT NULL REFERENCES responses(id) ON DELETE CASCADE,
  question_id   UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  value_text    TEXT,                  -- для type = 'text' / 'choice'
  value_number  NUMERIC,               -- для type = 'scale'
  -- ИИ-разметка тональности конкретного текстового ответа (заполняется после анализа)
  sentiment     TEXT CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_answers_response ON answers(response_id);
CREATE INDEX IF NOT EXISTS idx_answers_question ON answers(question_id);

-- ===================== ИИ-сводки по опросу =====================
CREATE TABLE IF NOT EXISTS insights (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id         UUID NOT NULL REFERENCES forms(id) ON DELETE CASCADE,
  responses_count INTEGER NOT NULL,         -- сколько ответов учтено в этой сводке
  top_positive    JSONB NOT NULL DEFAULT '[]'::jsonb,
  top_negative    JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary         TEXT NOT NULL DEFAULT '',
  recommendations JSONB NOT NULL DEFAULT '[]'::jsonb,
  sentiment_counts JSONB NOT NULL DEFAULT '{}'::jsonb, -- {positive: N, neutral: N, negative: N}
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_insights_form ON insights(form_id, created_at DESC);

-- ===================== Журнал обращений к ИИ-API =====================
CREATE TABLE IF NOT EXISTS ai_call_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  form_id       UUID REFERENCES forms(id) ON DELETE SET NULL,
  endpoint      TEXT NOT NULL,             -- например 'gemini:generateContent'
  status        TEXT NOT NULL CHECK (status IN ('success', 'rate_limited', 'error')),
  http_status   INTEGER,
  attempt       INTEGER NOT NULL DEFAULT 1,
  duration_ms   INTEGER,
  error_message TEXT,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_log_created ON ai_call_log(created_at DESC);

-- ===================== Сессии (простая серверная авторизация) =====================
CREATE TABLE IF NOT EXISTS sessions (
  token       TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at  TIMESTAMPTZ NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
