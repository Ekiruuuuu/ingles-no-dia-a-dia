import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import assessmentApi from "../api/assessment.mjs";

const originalFetch = globalThis.fetch;
const envNames = [
  "ALLOWED_ORIGINS",
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SECRET_KEY",
  "ASSESSMENT_TOKEN_SECRET"
];
const originalEnv = Object.fromEntries(envNames.map(name => [name, process.env[name]]));
const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const otherUserId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const questions = Array.from({ length: 15 }, (_, index) => ({
  id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
  level: "A1",
  question: `Question ${index + 1}`,
  options: ["Correct", "Wrong one", "Wrong two", "Wrong three"],
  correct_option: 0,
  topic: "to_be",
  active: true
}));
const lessonFixtures = [
  { id: "11111111-1111-4111-8111-111111111111", level: "A1", position: 1, title_pt: "Um", title_en: "One", body_pt: "Corpo.", body_en: "Body.", active: true },
  { id: "22222222-2222-4222-8222-222222222222", level: "A1", position: 2, title_pt: "Dois", title_en: "Two", body_pt: "Corpo.", body_en: "Body.", active: true },
  { id: "33333333-3333-4333-8333-333333333333", level: "A2", position: 1, title_pt: "Três", title_en: "Three", body_pt: "Corpo.", body_en: "Body.", active: true }
];
let attempts;
let certificates;
let lessonCompletions;
let studyDays;

const providerResponse = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

beforeEach(() => {
  process.env.ALLOWED_ORIGINS = "https://learner.github.io";
  process.env.SUPABASE_URL = "https://project.supabase.co";
  process.env.SUPABASE_ANON_KEY = "test-anon-key";
  process.env.SUPABASE_SECRET_KEY = "test-secret-key";
  process.env.ASSESSMENT_TOKEN_SECRET = "test-assessment-secret-with-at-least-32-characters";
  attempts = [];
  certificates = [];
  lessonCompletions = [];
  studyDays = [];

  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (url.pathname === "/auth/v1/user") {
      assert.equal(options.headers.apikey, "test-anon-key");
      const token = options.headers.Authorization;
      if (token === "Bearer test-token") return providerResponse({ id: userId, email: "student@example.com" });
      if (token === "Bearer other-token") return providerResponse({ id: otherUserId, email: "other@example.com" });
      return providerResponse({ message: "Unauthorized" }, 401);
    }

    assert.equal(options.headers.apikey, "test-secret-key");
    assert.equal(options.headers.Authorization, undefined);

    if (url.pathname.endsWith("/lessons")) {
      return providerResponse(lessonFixtures.map(({ active, ...lesson }) => lesson));
    }
    if (url.pathname.endsWith("/study_days") && options.method === "POST") {
      const row = JSON.parse(options.body);
      if (!studyDays.some(item => item.user_id === row.user_id && item.day === row.day)) studyDays.push(row);
      return new Response(null, { status: 201 });
    }
    if (url.pathname.endsWith("/study_days")) {
      const owner = (url.searchParams.get("user_id") || "").replace(/^eq\./, "");
      return providerResponse(studyDays.filter(item => item.user_id === owner).map(item => ({ day: item.day })));
    }
    if (url.pathname.endsWith("/lesson_completions") && options.method === "POST") {
      const row = JSON.parse(options.body);
      const exists = lessonCompletions.some(item =>
        item.user_id === row.user_id && item.lesson_id === row.lesson_id);
      if (!exists) lessonCompletions.push({ ...row, completed_at: new Date().toISOString() });
      return new Response(null, { status: 201 });
    }
    if (url.pathname.endsWith("/lesson_completions")) {
      const owner = (url.searchParams.get("user_id") || "").replace(/^eq\./, "");
      return providerResponse(lessonCompletions.filter(item => item.user_id === owner));
    }

    if (url.pathname.endsWith("/assessment_questions")) {
      if (url.searchParams.get("select").includes("correct_option")) {
        const filter = url.searchParams.get("id") || "";
        const ids = filter.replace(/^in\.\(/, "").replace(/\)$/, "").split(",");
        return providerResponse(questions
          .filter(question => ids.includes(question.id) && question.active)
          .map(({ id, correct_option, question, options, topic }) => ({ id, correct_option, question, options, topic })));
      }
      const level = (url.searchParams.get("level") || "").replace(/^eq\./, "");
      return providerResponse(questions
        .filter(question => question.level === level && question.active)
        .map(({ id, level: questionLevel, question, options }) => ({ id, level: questionLevel, question, options })));
    }

    if (url.pathname.endsWith("/test_attempts") && options.method === "POST") {
      const row = JSON.parse(options.body);
      if (attempts.some(attempt => attempt.id === row.id)) return providerResponse([], 201);
      attempts.push({ ...row, created_at: new Date().toISOString() });
      return providerResponse([attempts[attempts.length - 1]], 201);
    }
    if (url.pathname.endsWith("/test_attempts")) {
      const id = (url.searchParams.get("id") || "").replace(/^eq\./, "");
      const owner = (url.searchParams.get("user_id") || "").replace(/^eq\./, "");
      return providerResponse(attempts.filter(attempt =>
        (!id || attempt.id === id) && (!owner || attempt.user_id === owner)));
    }

    if (url.pathname.endsWith("/certificates") && options.method === "POST") {
      const row = JSON.parse(options.body);
      if (certificates.some(certificate => certificate.attempt_id === row.attempt_id)) return providerResponse([], 201);
      certificates.push({
        ...row,
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        issued_at: new Date().toISOString()
      });
      return providerResponse([certificates[certificates.length - 1]], 201);
    }
    if (url.pathname.endsWith("/certificates")) {
      const attemptId = (url.searchParams.get("attempt_id") || "").replace(/^eq\./, "");
      const owner = (url.searchParams.get("user_id") || "").replace(/^eq\./, "");
      return providerResponse(certificates.filter(certificate =>
        (!attemptId || certificate.attempt_id === attemptId) &&
        (!owner || certificate.user_id === owner)));
    }
    if (url.pathname === `/auth/v1/admin/users/${userId}` && options.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected mocked request: ${options.method || "GET"} ${url.pathname}`);
  };
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const name of envNames) {
    if (originalEnv[name] === undefined) delete process.env[name];
    else process.env[name] = originalEnv[name];
  }
});

const makeRequest = (body, options = {}) => new Request("https://project.vercel.app/api/assessment", {
  method: options.method || "POST",
  headers: {
    Origin: options.origin || "https://learner.github.io",
    "Content-Type": "application/json",
    Authorization: options.authorization || "Bearer test-token"
  },
  body: options.method && options.method !== "POST" ? undefined : JSON.stringify(body)
});

const completeLessons = async (level = "A1", authorization = "Bearer test-token") => {
  for (const lesson of lessonFixtures.filter(item => item.level === level)) {
    const response = await assessmentApi.fetch(makeRequest(
      { action: "complete_lesson", lessonId: lesson.id },
      { authorization }
    ));
    assert.equal(response.status, 200);
  }
};

const startTest = async (level = "A1", authorization = "Bearer test-token") => {
  await completeLessons(level, authorization);
  const response = await assessmentApi.fetch(makeRequest({ action: "start", level }, { authorization }));
  assert.equal(response.status, 200);
  return response.json();
};

const answerWith = (test, correctCount) => test.questions.map((question, index) => ({
  questionId: question.id,
  choiceIndex: index < correctCount ? 0 : 1
}));

const submitAnswers = (test, answers, authorization = "Bearer test-token") =>
  assessmentApi.fetch(makeRequest({ action: "submit", testToken: test.testToken, answers }, { authorization }));

const listLevels = async () => {
  const response = await assessmentApi.fetch(makeRequest({ action: "list_lessons" }));
  assert.equal(response.status, 200);
  return (await response.json()).levels;
};

test("requires every lesson in the level to be complete before its test starts", async () => {
  let response = await assessmentApi.fetch(makeRequest({ action: "start", level: "A1" }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "lessons_incomplete");

  await completeLessons("A1");
  response = await assessmentApi.fetch(makeRequest({ action: "start", level: "A1" }));
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.questions.length, 10);
  assert.equal(result.passMark, 80);
  assert.ok(result.testToken);
  assert.ok(result.questions.every(question => !("correct_option" in question)));
});

test("keeps later levels locked until the previous level is passed", async () => {
  await completeLessons("A1");
  const response = await assessmentApi.fetch(makeRequest({ action: "start", level: "A2" }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "level_locked");
});

test("does not allow lessons from a locked level", async () => {
  const response = await assessmentApi.fetch(makeRequest({
    action: "complete_lesson",
    lessonId: lessonFixtures[2].id
  }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, "level_locked");
  assert.equal(lessonCompletions.length, 0);
});

test("requires lessons in order within a level", async () => {
  const response = await assessmentApi.fetch(makeRequest({
    action: "complete_lesson",
    lessonId: lessonFixtures[1].id
  }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "lesson_out_of_order");
  assert.equal(lessonCompletions.length, 0);
});

test("completing the same lesson twice is harmless", async () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await assessmentApi.fetch(makeRequest({
      action: "complete_lesson",
      lessonId: lessonFixtures[0].id
    }));
    assert.equal(response.status, 200);
  }
  assert.equal(lessonCompletions.length, 1);
});

test("passing a level unlocks the next one, and failing does not", async () => {
  const failed = await startTest("A1");
  const failResponse = await submitAnswers(failed, answerWith(failed, 7));
  assert.equal((await failResponse.json()).attempt.passed, false);
  let a2 = (await listLevels()).find(item => item.level === "A2");
  assert.equal(a2.unlocked, false);

  const passing = await startTest("A1");
  const passResponse = await submitAnswers(passing, answerWith(passing, 8));
  assert.equal((await passResponse.json()).attempt.passed, true);
  a2 = (await listLevels()).find(item => item.level === "A2");
  assert.equal(a2.unlocked, true);

  const lessonResponse = await assessmentApi.fetch(makeRequest({
    action: "complete_lesson",
    lessonId: lessonFixtures[2].id
  }));
  assert.equal(lessonResponse.status, 200);
});

test("lesson list reports progress without the answer key", async () => {
  await completeLessons("A1");
  const response = await assessmentApi.fetch(makeRequest({ action: "list_lessons" }));
  const text = await response.text();
  assert.equal(response.status, 200);
  assert.doesNotMatch(text, /correct_option|correctChoice/);

  const a1 = JSON.parse(text).levels.find(item => item.level === "A1");
  assert.equal(a1.lessonsCompleted, 2);
  assert.equal(a1.canStart, true);
});

test("scores on the server and issues one certificate for a passing test", async () => {
  const test = await startTest("A1");
  let response = await submitAnswers(test, answerWith(test, 8));
  let result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.attempt.score, 80);
  assert.equal(result.attempt.passed, true);
  assert.ok(result.certificate.certificate_code.startsWith("BR-EN-"));
  assert.equal("review" in result, false);
  assert.doesNotMatch(JSON.stringify(result), /correct_option|correctChoice/);
  assert.deepEqual(result.weakTopics, [{ topic: "to_be", missed: 2 }]);

  response = await submitAnswers(test, answerWith(test, 8));
  result = await response.json();
  assert.equal(result.attempt.score, 80);
  assert.equal(certificates.length, 1);
  assert.equal(attempts.length, 1);
});

test("does not award a certificate below the pass mark", async () => {
  const test = await startTest("A1");
  const response = await submitAnswers(test, answerWith(test, 7));
  const result = await response.json();

  assert.equal(result.attempt.score, 70);
  assert.equal(result.attempt.passed, false);
  assert.equal(result.certificate, null);
  assert.equal(certificates.length, 0);
});

test("binds signed tests to the authenticated user and rejects incomplete answers", async () => {
  const test = await startTest("A1");
  const answers = test.questions.map(question => ({ questionId: question.id, choiceIndex: 0 }));

  let response = await submitAnswers(test, answers, "Bearer other-token");
  assert.equal(response.status, 400);

  response = await submitAnswers(test, answers.slice(0, 9));
  assert.equal(response.status, 400);
  assert.equal(attempts.length, 0);
});

test("requires a configured origin and authenticated user", async () => {
  let response = await assessmentApi.fetch(makeRequest(
    { action: "start", level: "A1" },
    { origin: "https://attacker.example" }
  ));
  assert.equal(response.status, 403);

  response = await assessmentApi.fetch(makeRequest(
    { action: "start", level: "A1" },
    { authorization: "Bearer invalid-token" }
  ));
  assert.equal(response.status, 401);
});

test("deletes the authenticated account through Supabase Admin", async () => {
  const response = await assessmentApi.fetch(makeRequest({ action: "delete_account" }));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).deleted, true);
});

const shiftDay = (day, count) => {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};
const todayUtc = () => new Date().toISOString().slice(0, 10);

const completeLessonOn = async (lessonId, localDate) => {
  const response = await assessmentApi.fetch(makeRequest({ action: "complete_lesson", lessonId, localDate }));
  assert.equal(response.status, 200);
};

const streakToday = async () => {
  const response = await assessmentApi.fetch(makeRequest({ action: "list_lessons", localDate: todayUtc() }));
  return (await response.json()).streak;
};

test("a finished lesson counts for its day, and consecutive days build a streak", async () => {
  const today = todayUtc();
  await completeLessonOn(lessonFixtures[0].id, shiftDay(today, -1));
  await completeLessonOn(lessonFixtures[1].id, today);
  assert.deepEqual(await streakToday(), { current: 2, todayDone: true });
});

test("yesterday keeps the streak alive until today's lesson is done", async () => {
  await completeLessonOn(lessonFixtures[0].id, shiftDay(todayUtc(), -1));
  assert.deepEqual(await streakToday(), { current: 1, todayDone: false });
});

test("a missed day resets the streak to zero", async () => {
  await completeLessonOn(lessonFixtures[0].id, shiftDay(todayUtc(), -2));
  assert.deepEqual(await streakToday(), { current: 0, todayDone: false });
});

test("completing an already finished lesson does not add another day", async () => {
  const today = todayUtc();
  await completeLessonOn(lessonFixtures[0].id, shiftDay(today, -1));
  await completeLessonOn(lessonFixtures[0].id, today);
  assert.equal(studyDays.length, 1);
});
