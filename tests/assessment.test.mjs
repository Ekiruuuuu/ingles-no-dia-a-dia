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
  active: true
}));
let attempts;
let certificates;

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

    if (url.pathname.endsWith("/assessment_questions")) {
      if (url.searchParams.get("select").includes("correct_option")) {
        const filter = url.searchParams.get("id") || "";
        const ids = filter.replace(/^in\.\(/, "").replace(/\)$/, "").split(",");
        return providerResponse(questions
          .filter(question => ids.includes(question.id) && question.active)
          .map(({ id, correct_option, question, options }) => ({ id, correct_option, question, options })));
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

const startTest = async (authorization = "Bearer test-token") => {
  const response = await assessmentApi.fetch(makeRequest(
    { action: "start", level: "A1" },
    { authorization }
  ));
  assert.equal(response.status, 200);
  return response.json();
};

test("starts authenticated tests without returning the answer key", async () => {
  const result = await startTest();
  assert.equal(result.questions.length, 10);
  assert.equal(result.passMark, 80);
  assert.ok(result.testToken);
  assert.ok(result.questions.every(question => !("correct_option" in question)));
});

test("scores on the server and issues one certificate for a passing test", async () => {
  const test = await startTest();
  const answers = test.questions.map((question, index) => ({
    questionId: question.id,
    choiceIndex: index < 8 ? 0 : 1
  }));
  const submit = () => assessmentApi.fetch(makeRequest({
    action: "submit",
    testToken: test.testToken,
    answers
  }));

  let response = await submit();
  let result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.attempt.score, 80);
  assert.equal(result.attempt.passed, true);
  assert.ok(result.certificate.certificate_code.startsWith("BR-EN-"));
  assert.equal(result.review.length, 10);
  assert.equal(result.review.filter(item => item.correct).length, 8);

  response = await submit();
  result = await response.json();
  assert.equal(result.attempt.score, 80);
  assert.equal(certificates.length, 1);
  assert.equal(attempts.length, 1);
});

test("does not award a certificate below the pass mark", async () => {
  const test = await startTest();
  const answers = test.questions.map((question, index) => ({
    questionId: question.id,
    choiceIndex: index < 7 ? 0 : 1
  }));
  const response = await assessmentApi.fetch(makeRequest({
    action: "submit",
    testToken: test.testToken,
    answers
  }));
  const result = await response.json();

  assert.equal(result.attempt.score, 70);
  assert.equal(result.attempt.passed, false);
  assert.equal(result.certificate, null);
  assert.equal(certificates.length, 0);
});

test("binds signed tests to the authenticated user and rejects incomplete answers", async () => {
  const test = await startTest();
  const answers = test.questions.map(question => ({ questionId: question.id, choiceIndex: 0 }));
  let response = await assessmentApi.fetch(makeRequest({
    action: "submit",
    testToken: test.testToken,
    answers
  }, { authorization: "Bearer other-token" }));
  assert.equal(response.status, 400);

  response = await assessmentApi.fetch(makeRequest({
    action: "submit",
    testToken: test.testToken,
    answers: answers.slice(0, 9)
  }));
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
