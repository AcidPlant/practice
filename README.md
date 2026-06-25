# ТЗ №3 — AI-аналитика обратной связи (опросы) · «Голос клиента»

MVP на рекомендованном стеке из ТЗ:

| Слой | Технология |
|---|---|
| Фронтенд | React 18 + Vite + Recharts |
| Бэкенд | Node.js + Express |
| БД | PostgreSQL (нативный, без Docker) |
| ИИ | Google Gemini API (free tier) |

---

## Что нужно установить заранее

- **Node.js ≥ 18** → [nodejs.org](https://nodejs.org)
- **PostgreSQL** (установленный и запущенный локально — инструкция ниже)
- Бесплатный **Gemini API-ключ** → [aistudio.google.com/app/apikey](https://aistudio.google.com/app/apikey)

---

## Установка PostgreSQL

### macOS

```bash
brew install postgresql@16
brew services start postgresql@16
```

Пользователь по умолчанию — ваш системный логин, пароль не нужен. В `.env`:
```
DATABASE_URL=postgres://ВАШ_ЛОГИН@localhost:5432/voice_of_client
```

### Ubuntu / Debian

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql
```

Задайте пароль пользователю `postgres`:
```bash
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'postgres';"
```

В `.env`:
```
DATABASE_URL=postgres://postgres:postgres@localhost:5432/voice_of_client
```

### Windows

Скачайте установщик с [postgresql.org/download/windows](https://www.postgresql.org/download/windows/).
Во время установки запомните пароль для пользователя `postgres`. После установки PostgreSQL уже запущен как служба Windows.

В `.env`:
```
DATABASE_URL=postgres://postgres:ВАШ_ПАРОЛЬ@localhost:5432/voice_of_client
```

---

## Запуск проекта (5 шагов)

### Шаг 1 — Бэкенд: зависимости и настройка

```bash
cd server
cp .env .env
```

Откройте `server/.env` и поправьте две строки:
1. `DATABASE_URL` — подставьте свой пользователь/пароль (см. таблицу выше)
2. `GEMINI_API_KEY` — вставьте ключ с aistudio.google.com

### Шаг 2 — Создание БД и демо-данных

```bash
cd server
npm install
npm run seed
```

Скрипт автоматически:
- подключится к системной БД `postgres`
- создаст базу `voice_of_client` (если её ещё нет)
- применит схему (`schema.sql` — 7 таблиц)
- создаст администратора `admin@example.com / demo1234`
- заполнит демо-опрос с **32 ответами** (порог ТЗ — ≥30 ✅)

Ожидаемый вывод:
```
[seed] БД "voice_of_client" создана.
[seed] Схема применена.
[seed] Создан администратор: admin@example.com / demo1234
[seed] Демо-опрос создан с 32 ответами.
[seed] Готово.
```

### Шаг 3 — Запустить бэкенд

```bash
# из папки server/
npm run dev
```

Сервер поднимется на **http://localhost:4000**.
Проверка: `curl http://localhost:4000/api/health` → `{"ok":true,...}`

### Шаг 4 — Запустить фронтенд (новый терминал)

```bash
cd client
npm install
npm run dev
```

Фронтенд поднимется на **http://localhost:5173**.

### Шаг 5 — Открыть в браузере

Откройте **http://localhost:5173** → попадёте на страницу входа.

**Войдите:**
- Email: `admin@example.com`
- Пароль: `demo1234`

---

## Что попробовать сразу после входа

1. **Дашборд** — демо-опрос с 32 ответами, графики тональности/динамики/оценок уже отображаются.
2. **«Сгенерировать ИИ-сводку»** — реальный запрос к Gemini, тональность по 32 ответам, темы «хвалят/критикуют», резюме, рекомендации.
3. Раскройте **«Журнал обращений к ИИ-API»** — время, статус (успех/429/ошибка), длительность.
4. **Конструктор** → создайте опрос → нажмите иконку копирования — получите реальную ссылку вида `http://localhost:5173/survey/{id}`.
5. Откройте ссылку в **инкогнито** (без авторизации) → только форма опроса, без дашборда. Отправьте ответ — он сразу появится на дашборде.
6. **«Ответы (CSV)»** — скачивается файл, кириллица открывается в Excel (UTF-8 BOM).

---

## Частые проблемы

### `npm run seed` — "не удалось подключиться к PostgreSQL"
- Убедитесь, что PostgreSQL запущен: `pg_isready` (macOS/Linux) или проверьте службы Windows.
- Проверьте `DATABASE_URL` в `server/.env` — особенно пользователя и пароль.
- На macOS без пароля: `postgres://ВАШ_СИСТЕМНЫЙ_ЛОГИН@localhost:5432/voice_of_client`

### `npm run seed` — "permission denied to create database"
Пользователь в `DATABASE_URL` не имеет права `CREATEDB`. Дайте права:
```bash
# от суперпользователя postgres
sudo -u postgres psql -c "ALTER USER ваш_пользователь CREATEDB;"
```
Или создайте БД вручную и запустите seed снова (CREATE TABLE IF NOT EXISTS идемпотентен):
```bash
createdb voice_of_client
npm run seed
```

### Порт 5432 занят
Возможно, уже запущен другой Postgres. Проверьте: `lsof -i :5432` (macOS/Linux).

---

## Переменные окружения (`server/.env`)

```env
# Обязательно поменять:
DATABASE_URL=postgres://postgres:postgres@localhost:5432/voice_of_client
GEMINI_API_KEY=...              # https://aistudio.google.com/app/apikey

# По умолчанию подходят для локальной разработки:
GEMINI_MODEL=gemini-2.0-flash
PORT=4000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
SESSION_SECRET=change_this_in_production
SESSION_TTL_HOURS=24
SEED_ADMIN_EMAIL=admin@example.com
SEED_ADMIN_PASSWORD=demo1234
```

`.env` добавлен в `.gitignore` — в репозиторий не попадёт.

---

## Структура проекта

```
voice-of-client/
├── server/
│   ├── .env.example
│   ├── package.json
│   └── src/
│       ├── index.js              # Express: маршруты, CORS, rate-limit
│       ├── db/
│       │   ├── schema.sql        # DDL — применяется seed'ом автоматически
│       │   ├── pool.js           # пул соединений pg
│       │   └── seed.js           # создаёт БД + схему + демо-данные
│       ├── middleware/auth.js    # requireAuth — серверная проверка сессии в БД
│       ├── ai/
│       │   ├── geminiClient.js   # Gemini + retry 429 + логирование в ai_call_log
│       │   └── prompts.js        # системный промпт и сборка запроса
│       └── routes/
│           ├── auth.js           # login / logout / me
│           ├── forms.js          # CRUD + публичный GET /public/:id
│           ├── responses.js      # приём ответов + CSV-экспорт
│           └── insights.js       # генерация ИИ-сводки + журнал + MD-экспорт
└── client/
    ├── vite.config.js            # прокси /api → :4000
    └── src/
        ├── App.jsx
        ├── api/client.js         # fetch-обёртка с Bearer-токеном
        ├── hooks/useAuth.jsx
        ├── pages/
        │   ├── LoginPage.jsx
        │   └── RespondPage.jsx   # публичная страница /survey/:formId
        └── components/
            ├── BuilderPage.jsx
            ├── DashboardPage.jsx
            ├── DashboardCharts.jsx
            └── QuestionField.jsx
```

---

## Авторизация — серверная, не клиентская заглушка

1. Пароль хранится только как **bcrypt-хеш** в `users.password_hash`.
2. При логине сервер делает `bcrypt.compare`, создаёт запись в таблице `sessions` со случайным токеном.
3. Каждый защищённый маршрут проходит через `requireAuth` — проверяет токен **в PostgreSQL**.
4. Публичные маршруты (`GET /api/forms/public/:id`, `POST /api/responses`) без авторизации — респондентам логин не нужен.

---

## Вне рамок MVP

A/B-тесты форм, интеграции с CRM, расширенная сегментация. Из специфики реализации: PDF-экспорт (есть CSV + Markdown), многопользовательские роли (таблица `users` готова, UI регистрации нет).
