import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const LEVELS = ["A1", "A2", "B1", "B2", "C1"];
const QUESTION_COUNT = 10;
const PASS_MARK = 80;
const MAX_BODY_BYTES = 24000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const json = (data, status, headers) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers
    }
  });

// The live learner site is always allowed, so the API keeps working even if the
// ALLOWED_ORIGINS setting is missing or mistyped. Extra origins can still be added there.
const DEFAULT_ALLOWED_ORIGINS = ["https://ekiruuuu.github.io", "http://127.0.0.1:4173"];

function getCorsHeaders(origin) {
  const allowedOrigins = [
    ...DEFAULT_ALLOWED_ORIGINS,
    ...(process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map(value => value.trim())
      .filter(Boolean)
  ];

  if (!origin || !allowedOrigins.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY || "";
  const secretKey = process.env.SUPABASE_SECRET_KEY || "";
  const tokenSecret = process.env.ASSESSMENT_TOKEN_SECRET || "";
  if (!url || !anonKey || !secretKey || tokenSecret.length < 32) return null;
  return { url, anonKey, secretKey, tokenSecret };
}

async function authenticate(request, config) {
  const authorization = request.headers.get("authorization") || "";
  const match = authorization.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  if (!match) return null;

  const response = await fetch(`${config.url}/auth/v1/user`, {
    headers: {
      apikey: config.anonKey,
      Authorization: `Bearer ${match[1]}`
    }
  });
  if (!response.ok) return null;

  const user = await response.json();
  return user && typeof user.id === "string" && UUID_PATTERN.test(user.id) ? user : null;
}

async function supabaseRequest(config, path, options = {}) {
  const headers = {
    apikey: config.secretKey,
    "Content-Type": "application/json"
  };
  if (options.prefer) headers.Prefer = options.prefer;

  const response = await fetch(`${config.url}/rest/v1/${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  if (!response.ok) {
    console.error("Supabase database request failed with status", response.status);
    throw new Error("Database request failed.");
  }
  if (response.status === 204) return null;

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function signPayload(payload, secret) {
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}

function verifyPayload(token, secret) {
  if (typeof token !== "string" || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const expected = createHmac("sha256", secret).update(parts[0]).digest();
  let actual;
  try {
    actual = Buffer.from(parts[1], "base64url");
  } catch (error) {
    return null;
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  } catch (error) {
    return null;
  }
  if (!payload || payload.expiresAt <= Date.now() ||
    !UUID_PATTERN.test(payload.userId || "") ||
    !UUID_PATTERN.test(payload.testId || "") ||
    !LEVELS.includes(payload.level) ||
    !Array.isArray(payload.questionIds) ||
    payload.questionIds.length !== QUESTION_COUNT ||
    !payload.questionIds.every(id => UUID_PATTERN.test(id))) {
    return null;
  }
  return payload;
}

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const utcToday = () => new Date().toISOString().slice(0, 10);
const isValidDay = value => typeof value === "string" && DAY_PATTERN.test(value) &&
  !Number.isNaN(Date.parse(value + "T00:00:00Z"));
// Accept only a day within two days of the server's clock, so the streak can't be pushed far into the future.
const isRecentDay = value => isValidDay(value) &&
  Math.abs(Date.parse(value + "T00:00:00Z") - Date.parse(utcToday() + "T00:00:00Z")) <= 2 * DAY_MS;
const addDays = (day, count) => {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};

// Consecutive days up to today. Yesterday keeps the streak alive until today's lesson is done.
function computeStreak(days, today) {
  const done = new Set(days);
  let cursor = done.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (done.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  return { current, todayDone: done.has(today) };
}

async function loadStudyDays(config, user) {
  const query = new URLSearchParams({ select: "day", user_id: `eq.${user.id}` });
  const rows = await supabaseRequest(config, `study_days?${query}`);
  return Array.isArray(rows) ? rows.map(row => row.day) : [];
}

// ---------- Lessons and level unlocking ----------

// Loads lessons, the learner's completed lessons, and levels they have passed.
async function loadLessonState(config, user) {
  const lessonQuery = new URLSearchParams({
    select: "id,level,position,title_pt,title_en,body_pt,body_en",
    active: "eq.true",
    order: "level.asc,position.asc"
  });
  const completionQuery = new URLSearchParams({
    select: "lesson_id",
    user_id: `eq.${user.id}`
  });
  const attemptQuery = new URLSearchParams({
    select: "level,passed",
    user_id: `eq.${user.id}`
  });

  const [lessons, completions, attempts] = await Promise.all([
    supabaseRequest(config, `lessons?${lessonQuery}`),
    supabaseRequest(config, `lesson_completions?${completionQuery}`),
    supabaseRequest(config, `test_attempts?${attemptQuery}`)
  ]);

  return {
    lessons: Array.isArray(lessons) ? lessons : [],
    completed: new Set((Array.isArray(completions) ? completions : []).map(row => row.lesson_id)),
    passedLevels: new Set((Array.isArray(attempts) ? attempts : [])
      .filter(row => row.passed === true)
      .map(row => row.level))
  };
}

// A1 is always open. Each later level opens when the level before it is passed.
// Lessons open in order, and a level's test opens when all its lessons are complete.
function buildLevelStates(state) {
  return LEVELS.map((level, index) => {
    const unlocked = index === 0 || state.passedLevels.has(LEVELS[index - 1]);
    const levelLessons = state.lessons
      .filter(lesson => lesson.level === level)
      .sort((a, b) => a.position - b.position);

    let previousDone = true;
    const lessons = levelLessons.map(lesson => {
      const completed = state.completed.has(lesson.id);
      const item = {
        id: lesson.id,
        position: lesson.position,
        title: { pt: lesson.title_pt, en: lesson.title_en },
        body: { pt: lesson.body_pt, en: lesson.body_en },
        completed,
        locked: !completed && (!unlocked || !previousDone)
      };
      previousDone = previousDone && completed;
      return item;
    });

    const lessonsCompleted = lessons.filter(lesson => lesson.completed).length;
    return {
      level,
      unlocked,
      passed: state.passedLevels.has(level),
      lessonsTotal: lessons.length,
      lessonsCompleted,
      canStart: unlocked && lessons.length > 0 && lessonsCompleted === lessons.length,
      lessons
    };
  });
}

async function listLessons(config, user, localDate) {
  const state = await loadLessonState(config, user);
  const days = await loadStudyDays(config, user);
  const today = isRecentDay(localDate) ? localDate : utcToday();
  return {
    status: 200,
    body: { levels: buildLevelStates(state), streak: computeStreak(days, today) }
  };
}

async function completeLesson(config, user, lessonId, localDate) {
  if (typeof lessonId !== "string" || !UUID_PATTERN.test(lessonId)) {
    return { status: 400, body: { error: "Choose a valid lesson.", code: "invalid_request" } };
  }

  const levels = buildLevelStates(await loadLessonState(config, user));
  let target = null;
  let level = null;
  for (const item of levels) {
    const found = item.lessons.find(lesson => lesson.id === lessonId);
    if (found) {
      target = found;
      level = item;
      break;
    }
  }
  if (!target) {
    return { status: 404, body: { error: "Lesson not found.", code: "lesson_not_found" } };
  }
  if (!level.unlocked) {
    return { status: 403, body: { error: "This level is still locked.", code: "level_locked" } };
  }
  if (target.completed) {
    return { status: 200, body: { completed: true, lessonId } };
  }
  if (target.locked) {
    return { status: 400, body: { error: "Finish the previous lesson first.", code: "lesson_out_of_order" } };
  }

  await supabaseRequest(config, "lesson_completions?on_conflict=user_id,lesson_id", {
    method: "POST",
    body: { user_id: user.id, lesson_id: lessonId },
    prefer: "resolution=ignore-duplicates,return=minimal"
  });
  if (isRecentDay(localDate)) {
    await supabaseRequest(config, "study_days?on_conflict=user_id,day", {
      method: "POST",
      body: { user_id: user.id, day: localDate },
      prefer: "resolution=ignore-duplicates,return=minimal"
    });
  }
  return { status: 200, body: { completed: true, lessonId } };
}

// ---------- Tests ----------

async function startTest(config, user, level) {
  if (!LEVELS.includes(level)) {
    return { status: 400, body: { error: "Choose a valid level.", code: "invalid_request" } };
  }

  const levelState = buildLevelStates(await loadLessonState(config, user))
    .find(item => item.level === level);
  if (!levelState.unlocked) {
    return { status: 403, body: { error: "This level is still locked.", code: "level_locked" } };
  }
  if (!levelState.canStart) {
    return { status: 403, body: { error: "Complete all lessons in this level first.", code: "lessons_incomplete" } };
  }

  const query = new URLSearchParams({
    select: "id,level,question,options",
    level: `eq.${level}`,
    active: "eq.true"
  });
  const bank = await supabaseRequest(config, `assessment_questions?${query}`);
  if (!Array.isArray(bank) || bank.length < QUESTION_COUNT) {
    return { status: 503, body: { error: "This level is not ready yet.", code: "assessment_not_ready" } };
  }

  const shuffled = bank.slice();
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }

  const questions = shuffled.slice(0, QUESTION_COUNT);
  if (questions.some(item =>
    !UUID_PATTERN.test(item.id || "") ||
    typeof item.question !== "string" ||
    !Array.isArray(item.options) ||
    item.options.length !== 4 ||
    !item.options.every(option => typeof option === "string"))) {
    return { status: 503, body: { error: "The question bank contains an invalid question.", code: "assessment_not_ready" } };
  }

  const testId = randomUUID();
  const testToken = signPayload({
    userId: user.id,
    level,
    testId,
    questionIds: questions.map(item => item.id),
    expiresAt: Date.now() + 60 * 60 * 1000
  }, config.tokenSecret);

  return {
    status: 200,
    body: {
      testToken,
      level,
      questionCount: QUESTION_COUNT,
      passMark: PASS_MARK,
      questions: questions.map(({ id, question, options }) => ({ id, question, options }))
    }
  };
}

async function submitTest(config, user, body) {
  const payload = verifyPayload(body.testToken, config.tokenSecret);
  if (!payload || payload.userId !== user.id) {
    return { status: 400, body: { error: "This test session has expired. Start a new test.", code: "invalid_test" } };
  }

  if (!Array.isArray(body.answers) || body.answers.length !== QUESTION_COUNT) {
    return { status: 400, body: { error: "Answer every question before submitting.", code: "invalid_answers" } };
  }

  const answers = new Map();
  for (const answer of body.answers) {
    if (!answer || !payload.questionIds.includes(answer.questionId) ||
      !Number.isInteger(answer.choiceIndex) || answer.choiceIndex < 0 || answer.choiceIndex > 3 ||
      answers.has(answer.questionId)) {
      return { status: 400, body: { error: "The submitted answers are invalid.", code: "invalid_answers" } };
    }
    answers.set(answer.questionId, answer.choiceIndex);
  }
  if (answers.size !== QUESTION_COUNT) {
    return { status: 400, body: { error: "Answer every question before submitting.", code: "invalid_answers" } };
  }

  const idFilter = `in.(${payload.questionIds.join(",")})`;
  const questionQuery = new URLSearchParams({
    select: "id,correct_option,topic",
    id: idFilter,
    level: `eq.${payload.level}`,
    active: "eq.true"
  });
  const answerKey = await supabaseRequest(config, `assessment_questions?${questionQuery}`);
  if (!Array.isArray(answerKey) || answerKey.length !== QUESTION_COUNT) {
    return { status: 503, body: { error: "The question bank changed. Please start a new test.", code: "assessment_not_ready" } };
  }

  const correctCount = answerKey.reduce((count, item) =>
    count + (answers.get(item.id) === item.correct_option ? 1 : 0), 0);

  // Count missed questions per topic. This never reveals which option was correct.
  const missedByTopic = new Map();
  for (const item of answerKey) {
    if (answers.get(item.id) !== item.correct_option && item.topic) {
      missedByTopic.set(item.topic, (missedByTopic.get(item.topic) || 0) + 1);
    }
  }
  const weakTopics = [...missedByTopic.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([topic, missed]) => ({ topic, missed }));
  const score = Math.round(correctCount / QUESTION_COUNT * 100);
  const passed = score >= PASS_MARK;
  const attemptBody = {
    id: payload.testId,
    user_id: user.id,
    level: payload.level,
    score,
    correct_count: correctCount,
    question_count: QUESTION_COUNT,
    passed
  };

  await supabaseRequest(config, "test_attempts?on_conflict=id", {
    method: "POST",
    body: attemptBody,
    prefer: "resolution=ignore-duplicates,return=representation"
  });

  const attemptQuery = new URLSearchParams({
    select: "id,level,score,correct_count,question_count,passed,created_at",
    id: `eq.${payload.testId}`,
    user_id: `eq.${user.id}`,
    limit: "1"
  });
  const attempts = await supabaseRequest(config, `test_attempts?${attemptQuery}`);
  const attempt = Array.isArray(attempts) ? attempts[0] : null;
  if (!attempt) throw new Error("Saved test attempt could not be retrieved.");

  let certificate = null;
  if (attempt.passed) {
    const certificateBody = {
      user_id: user.id,
      attempt_id: attempt.id,
      level: attempt.level,
      score: attempt.score,
      certificate_code: `BR-EN-${randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase()}`
    };
    await supabaseRequest(config, "certificates?on_conflict=attempt_id", {
      method: "POST",
      body: certificateBody,
      prefer: "resolution=ignore-duplicates,return=representation"
    });

    const certificateQuery = new URLSearchParams({
      select: "id,level,score,certificate_code,issued_at",
      attempt_id: `eq.${attempt.id}`,
      user_id: `eq.${user.id}`,
      limit: "1"
    });
    const certificates = await supabaseRequest(config, `certificates?${certificateQuery}`);
    certificate = Array.isArray(certificates) ? certificates[0] || null : null;
    if (!certificate) throw new Error("Issued certificate could not be retrieved.");
  }

  return {
    status: 200,
    body: {
      attempt,
      certificate,
      passMark: PASS_MARK,
      weakTopics
    }
  };
}

async function listProgress(config, user) {
  const attemptQuery = new URLSearchParams({
    select: "id,level,score,correct_count,question_count,passed,created_at",
    user_id: `eq.${user.id}`,
    order: "created_at.desc",
    limit: "50"
  });
  const certificateQuery = new URLSearchParams({
    select: "id,level,score,certificate_code,issued_at,attempt_id",
    user_id: `eq.${user.id}`,
    order: "issued_at.desc",
    limit: "50"
  });
  const [attempts, certificates] = await Promise.all([
    supabaseRequest(config, `test_attempts?${attemptQuery}`),
    supabaseRequest(config, `certificates?${certificateQuery}`)
  ]);
  return {
    status: 200,
    body: {
      attempts: Array.isArray(attempts) ? attempts : [],
      certificates: Array.isArray(certificates) ? certificates : []
    }
  };
}

export default {
  async fetch(request) {
    const corsHeaders = getCorsHeaders(request.headers.get("origin"));
    if (!corsHeaders) {
      return json({ error: "Origin not allowed.", code: "origin_not_allowed" }, 403);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (request.method !== "POST") {
      return json({ error: "Method not allowed.", code: "method_not_allowed" }, 405, corsHeaders);
    }
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return json({ error: "Content-Type must be application/json.", code: "invalid_content_type" }, 415, corsHeaders);
    }
    if (Number(request.headers.get("content-length") || 0) > MAX_BODY_BYTES) {
      return json({ error: "Request is too large.", code: "request_too_large" }, 413, corsHeaders);
    }

    const config = getSupabaseConfig();
    if (!config) {
      return json({ error: "Assessment service is not configured.", code: "service_unavailable" }, 503, corsHeaders);
    }

    let body;
    try {
      body = await request.json();
    } catch (error) {
      return json({ error: "Invalid JSON request.", code: "invalid_request" }, 400, corsHeaders);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "Invalid request.", code: "invalid_request" }, 400, corsHeaders);
    }

    try {
      const user = await authenticate(request, config);
      if (!user) {
        return json({ error: "Sign in to continue.", code: "auth_required" }, 401, corsHeaders);
      }

      let result;
      if (body.action === "start") {
        result = await startTest(config, user, body.level);
      } else if (body.action === "submit") {
        result = await submitTest(config, user, body);
      } else if (body.action === "list") {
        result = await listProgress(config, user);
      } else if (body.action === "list_lessons") {
        result = await listLessons(config, user, body.localDate);
      } else if (body.action === "complete_lesson") {
        result = await completeLesson(config, user, body.lessonId, body.localDate);
      } else if (body.action === "delete_account") {
        const response = await fetch(`${config.url}/auth/v1/admin/users/${user.id}`, {
          method: "DELETE",
          headers: {
            apikey: config.secretKey
          }
        });
        if (!response.ok) {
          console.error("Supabase account deletion failed with status", response.status);
          throw new Error("Account deletion failed.");
        }
        result = { status: 200, body: { deleted: true } };
      } else {
        result = { status: 400, body: { error: "Choose a supported action.", code: "invalid_request" } };
      }
      return json(result.body, result.status, corsHeaders);
    } catch (error) {
      console.error("Assessment request failed.");
      return json({ error: "Could not complete the assessment request.", code: "service_error" }, 503, corsHeaders);
    }
  }
};
