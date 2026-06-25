import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import pg from "pg";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

dotenv.config();

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL || "admin@example.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD || "demo1234";
const __dir = dirname(fileURLToPath(import.meta.url));

const DEMO_RESPONSE_ROWS = [
  [5, "Сразу", "Оператор быстро разобрался в проблеме и объяснил всё понятным языком.", "Можно добавить чат прямо в личном кабинете."],
  [4, "В течение часа", "Вежливо ответили и решили вопрос с первого раза.", "Долго искал, куда писать — кнопка поддержки спрятана."],
  [2, "Дольше суток", "Когда дозвонился, помогли.", "Очень долго ждал ответа в чате, пришлось писать дважды."],
  [5, "Сразу", "Понравилась скорость и то, что не пришлось повторять проблему дважды.", "Всё устроило."],
  [3, "В течение дня", "Подробно объяснили процесс возврата.", "Хотелось бы более быстрого первого ответа."],
  [1, "Дольше суток", "—", "Ждал ответа двое суток, проблема так и не решена до конца."],
  [4, "В течение часа", "Оператор был доброжелателен и предложил решение, о котором я не знал.", "Интерфейс чата иногда зависает."],
  [5, "Сразу", "Очень быстро и по делу, прямо как с живым человеком.", "Замечаний нет."],
  [2, "В течение дня", "В итоге проблему решили.", "Слишком много уточняющих вопросов, прежде чем перешли к делу."],
  [4, "Сразу", "Чётко объяснили сроки и держали в курсе.", "Было бы удобно получать уведомления по почте, а не только в чате."],
  [3, "В течение часа", "Спасибо за терпение, вопрос был непростой.", "Ответ был немного шаблонным на первом этапе."],
  [5, "Сразу", "Лучшая поддержка, с которой я сталкивался — реально помогли разобраться.", "Нет, всё отлично."],
  [5, "Сразу", "Отвечают по делу, без лишних формальностей.", "—"],
  [1, "Дольше суток", "Ничего не понравилось.", "Три дня ждал ответа на простой вопрос, это неприемлемо."],
  [4, "В течение часа", "Оператор перезвонил сам, не пришлось ждать на линии.", "Хотелось бы единый номер для всех вопросов, а не несколько отделов."],
  [3, "В течение дня", "В целом нормально, проблему решили.", "Первое сообщение осталось без ответа сутки, потом пошло быстрее."],
  [5, "Сразу", "Очень внимательный оператор, уточнил все детали и сразу предложил решение.", "Замечаний нет, всё прошло гладко."],
  [2, "Дольше суток", "Помогли только после второго обращения.", "Первый оператор просто не понял суть вопроса и закрыл тикет."],
  [4, "В течение дня", "Понравилось, что прислали пошаговую инструкцию письмом.", "Инструкция была немного устаревшей, пара шагов не совпадала с интерфейсом."],
  [5, "В течение часа", "Решили вопрос с первого сообщения, очень профессионально.", "Нет, всё понравилось."],
  [3, "Сразу", "Быстро ответили, но пришлось объяснять ситуацию заново оператору.", "Видимо, не видят историю предыдущих обращений — раздражает повторяться."],
  [1, "Дольше суток", "Долго не было ответа вообще.", "Бот в чате просто зациклил один и тот же шаблонный ответ, живой человек так и не подключился."],
  [4, "Сразу", "Приятное общение, оператор был в хорошем настроении и это чувствовалось.", "Хотелось бы видеть статус заявки в личном кабинете, а не только в письмах."],
  [5, "В течение часа", "Разобрались в нестандартной ситуации, не отправляли по кругу между отделами.", "Всё отлично, продолжайте в том же духе."],
  [2, "В течение дня", "Ответили вежливо, но решение предложили не сразу.", "Пришлось самому предлагать варианты решения, ощущение, что оператор не уверен."],
  [4, "Сразу", "Чат работает быстро, ответ пришёл почти мгновенно.", "Иногда оператор копирует явно заготовленный текст, видно по форматированию."],
  [3, "В течение часа", "Вопрос решили, но не объяснили, почему вообще возникла проблема.", "Хотелось бы получать более подробное объяснение причины, а не только решение."],
  [5, "Сразу", "Очень довольна — задали уточняющий вопрос и сразу попали в суть проблемы.", "Нет, ничего."],
  [1, "В течение дня", "Решение предложили, но оно не сработало.", "Пришлось писать ещё раз с тем же вопросом — ощущение, что меня не услышали с первого раза."],
  [4, "Дольше суток", "Когда наконец ответили, помогли подробно и терпеливо.", "Слишком долгое ожидание первого ответа — больше суток для простого вопроса это много."],
  [5, "В течение часа", "Оператор сам предложил более удобный вариант решения, о котором я не знал.", "Всё устроило, спасибо."],
  [3, "Сразу", "Быстрый ответ, но пришлось уточнять формулировку вопроса несколько раз.", "Можно сделать форму обращения более структурированной, чтобы сразу указывать суть."],
];

/**
 * Шаг 0: создаём БД если не существует, применяем схему.
 * Подключаемся к системной БД "postgres" (она всегда есть в Postgres),
 * CREATE DATABASE, затем применяем schema.sql напрямую к целевой БД.
 */
async function ensureDatabaseAndSchema() {
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    console.error("[seed] DATABASE_URL не задан в server/.env");
    process.exit(1);
  }

  const url = new URL(dbUrl);
  const targetDb = url.pathname.replace(/^\//, "");
  const adminUrl = new URL(dbUrl);
  adminUrl.pathname = "/postgres"; // системная БД

  // 1. Создаём БД если нет
  const adminClient = new pg.Client({ connectionString: adminUrl.toString() });
  try {
    await adminClient.connect();
    const exists = await adminClient.query(
      "SELECT 1 FROM pg_database WHERE datname = $1", [targetDb]
    );
    if (!exists.rows.length) {
      await adminClient.query(`CREATE DATABASE "${targetDb}"`);
      console.log(`[seed] БД "${targetDb}" создана.`);
    } else {
      console.log(`[seed] БД "${targetDb}" уже существует.`);
    }
  } catch (err) {
    console.error(`[seed] Не удалось подключиться к PostgreSQL: ${err.message}`);
    console.error(`[seed] Убедитесь, что PostgreSQL запущен и DATABASE_URL корректен.`);
    console.error(`[seed] DATABASE_URL = ${dbUrl.replace(/:[^:@]+@/, ":****@")}`);
    process.exit(1);
  } finally {
    await adminClient.end();
  }

  // 2. Применяем схему к целевой БД (CREATE TABLE IF NOT EXISTS — идемпотентно)
  const schemaClient = new pg.Client({ connectionString: dbUrl });
  try {
    await schemaClient.connect();
    const schemaSql = readFileSync(join(__dir, "schema.sql"), "utf8");
    await schemaClient.query(schemaSql);
    console.log("[seed] Схема применена.");
  } finally {
    await schemaClient.end();
  }
}

async function seed() {
  await ensureDatabaseAndSchema();

  // Теперь импортируем pool — БД точно существует
  const { pool, query, withTransaction } = await import("./pool.js");

  console.log("[seed] Подключение:", process.env.DATABASE_URL?.replace(/:[^:@]+@/, ":****@"));

  // 1. Администратор
  const existingAdmin = await query("SELECT id FROM users WHERE email = $1", [ADMIN_EMAIL]);
  let adminId;
  if (existingAdmin.rows[0]) {
    adminId = existingAdmin.rows[0].id;
    console.log(`[seed] Администратор ${ADMIN_EMAIL} уже существует, пропускаем.`);
  } else {
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    const result = await query(
      "INSERT INTO users (email, password_hash, display_name) VALUES ($1, $2, $3) RETURNING id",
      [ADMIN_EMAIL, passwordHash, "Администратор"]
    );
    adminId = result.rows[0].id;
    console.log(`[seed] Создан администратор: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  }

  // 2. Демо-опрос
  const existingForms = await query("SELECT id FROM forms WHERE owner_id = $1", [adminId]);
  if (existingForms.rows[0]) {
    console.log("[seed] У администратора уже есть опросы, пропускаем демо-данные.");
    await pool.end();
    return;
  }

  await withTransaction(async (client) => {
    const formResult = await client.query(
      "INSERT INTO forms (owner_id, title, description) VALUES ($1, $2, $3) RETURNING id",
      [adminId,
       "Обратная связь о работе поддержки",
       "Короткий опрос после обращения в службу поддержки."]
    );
    const formId = formResult.rows[0].id;

    const questions = [
      { type: "scale", label: "Насколько вы довольны качеством поддержки?", scaleMin: 1, scaleMax: 5 },
      { type: "choice", label: "Как быстро вам ответили?", options: ["Сразу", "В течение часа", "В течение дня", "Дольше суток"] },
      { type: "text", label: "Что вам понравилось больше всего?" },
      { type: "text", label: "Что стоит улучшить?" },
    ];

    const questionIds = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const qResult = await client.query(
        "INSERT INTO questions (form_id, position, type, label, scale_min, scale_max, options) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id",
        [formId, i, q.type, q.label, q.scaleMin || null, q.scaleMax || null, q.options ? JSON.stringify(q.options) : null]
      );
      questionIds.push(qResult.rows[0].id);
    }
    const [scaleQId, choiceQId, text1QId, text2QId] = questionIds;

    for (let i = 0; i < DEMO_RESPONSE_ROWS.length; i++) {
      const [scaleVal, choiceVal, text1Val, text2Val] = DEMO_RESPONSE_ROWS[i];
      const createdAt = new Date(Date.now() - (DEMO_RESPONSE_ROWS.length - i) * 11 * 3600 * 1000);
      const respResult = await client.query(
        "INSERT INTO responses (form_id, created_at) VALUES ($1, $2) RETURNING id",
        [formId, createdAt]
      );
      const responseId = respResult.rows[0].id;
      await client.query("INSERT INTO answers (response_id, question_id, value_number) VALUES ($1,$2,$3)", [responseId, scaleQId, scaleVal]);
      await client.query("INSERT INTO answers (response_id, question_id, value_text) VALUES ($1,$2,$3)", [responseId, choiceQId, choiceVal]);
      await client.query("INSERT INTO answers (response_id, question_id, value_text) VALUES ($1,$2,$3)", [responseId, text1QId, text1Val]);
      await client.query("INSERT INTO answers (response_id, question_id, value_text) VALUES ($1,$2,$3)", [responseId, text2QId, text2Val]);
    }
    console.log(`[seed] Демо-опрос создан с ${DEMO_RESPONSE_ROWS.length} ответами.`);
  });

  await pool.end();
  console.log("[seed] Готово.");
}

seed().catch((err) => {
  console.error("[seed] Ошибка:", err.message);
  process.exit(1);
});
