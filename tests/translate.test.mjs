import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import translateApi from "../api/translate.mjs";

const originalFetch = globalThis.fetch;
const envKeys = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "MYMEMORY_EMAIL",
  "ALLOWED_ORIGINS"
];
const originalEnv = Object.fromEntries(envKeys.map(key => [key, process.env[key]]));

beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "test-api-key";
  process.env.ALLOWED_ORIGINS = "https://learner.github.io";
  delete process.env.ANTHROPIC_MODEL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.MYMEMORY_EMAIL;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of envKeys) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

const request = (body, options = {}) => new Request("https://translator.vercel.app/api/translate", {
  method: options.method || "POST",
  headers: {
    Origin: options.origin || "https://learner.github.io",
    "Content-Type": "application/json"
  },
  body: options.method && options.method !== "POST" ? undefined : JSON.stringify(body)
});

const mockProvider = (content, status = 200) => {
  let captured;
  globalThis.fetch = async (url, options = {}) => {
    captured = {
      url: String(url),
      options,
      body: options.body ? JSON.parse(options.body) : null
    };
    return new Response(JSON.stringify(content), { status });
  };
  return () => captured;
};

test("translates in both directions using the configured Claude model", async () => {
  const capture = mockProvider({ content: [{ type: "text", text: "Como foi o seu fim de semana?" }] });

  const response = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "How was your weekend?"
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    text: "Como foi o seu fim de semana?",
    provider: "anthropic"
  });
  assert.equal(capture().body.model, "claude-haiku-5-5");
  assert.match(capture().body.system, /Brazilian Portuguese/);
  assert.equal(capture().body.messages[0].content, "How was your weekend?");

  process.env.ANTHROPIC_MODEL = "custom-model";
  const secondCapture = mockProvider({ content: [{ type: "text", text: "Good morning" }] });
  const reverseResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "pt-en",
    text: "Bom dia"
  }));
  assert.equal((await reverseResponse.json()).text, "Good morning");
  assert.equal(secondCapture().body.model, "custom-model");
});

test("uses Gemini free tier when GEMINI_API_KEY is configured", async () => {
  process.env.GEMINI_API_KEY = "test-gemini-key";
  const capture = mockProvider({
    candidates: [{ content: { parts: [{ text: "Bom dia!" }] } }]
  });

  const response = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "Good morning!"
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Bom dia!", provider: "gemini" });
  assert.match(capture().url, /gemini-3\.8-flash:generateContent/);
});

test("falls back to free MyMemory when Anthropic has no billing credits", async () => {
  const calls = [];
  globalThis.fetch = async url => {
    const urlString = String(url);
    calls.push(urlString);
    if (urlString.includes("api.anthropic.com")) {
      return new Response(JSON.stringify({
        error: { type: "invalid_request_error", message: "Your credit balance is too low" }
      }), { status: 400 });
    }
    return new Response(JSON.stringify({
      responseStatus: 200,
      quotaFinished: false,
      responseData: { translatedText: "Como vai você?" }
    }), { status: 200 });
  };

  const response = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "How are you?"
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Como vai você?", provider: "mymemory" });
  assert.equal(calls.length, 2);
  assert.match(calls[1], /api\.mymemory\.translated\.net\/get/);
});

test("uses MyMemory directly with zero AI keys and reports study tips unavailable", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  mockProvider({
    responseStatus: 200,
    quotaFinished: false,
    responseData: { translatedText: "Hello friend" }
  });

  const translateResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "pt-en",
    text: "Olá amigo"
  }));
  assert.equal(translateResponse.status, 200);
  assert.deepEqual(await translateResponse.json(), { text: "Hello friend", provider: "mymemory" });

  const explainResponse = await translateApi.fetch(request({
    action: "explain",
    direction: "pt-en",
    sourceText: "Olá amigo",
    translatedText: "Hello friend"
  }));
  assert.equal(explainResponse.status, 503);
  assert.equal((await explainResponse.json()).code, "study_tip_unavailable");
});

test("creates concise study explanations in Brazilian Portuguese", async () => {
  const capture = mockProvider({ content: [{ type: "text", text: "Dica de estudo" }] });
  const response = await translateApi.fetch(request({
    action: "explain",
    direction: "pt-en",
    sourceText: "Bom dia",
    translatedText: "Good morning"
  }));

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: "Dica de estudo", provider: "anthropic" });
  assert.match(capture().body.system, /Brazilian Portuguese/);
  assert.match(capture().body.messages[0].content, /Good morning/);
});

test("rejects unapproved origins and invalid inputs without calling the provider", async () => {
  let providerCalled = false;
  globalThis.fetch = async () => {
    providerCalled = true;
    return new Response();
  };

  const originResponse = await translateApi.fetch(request(
    { action: "translate", direction: "en-pt", text: "Hello" },
    { origin: "https://unexpected.example" }
  ));
  assert.equal(originResponse.status, 403);

  const invalidResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "unknown",
    text: "Hello"
  }));
  assert.equal(invalidResponse.status, 400);

  const oversizedResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "x".repeat(3001)
  }));
  assert.equal(oversizedResponse.status, 400);
  assert.equal(providerCalled, false);
});

test("handles preflight and rejects unsupported methods", async () => {
  const preflight = await translateApi.fetch(request({}, { method: "OPTIONS" }));
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("access-control-allow-origin"), "https://learner.github.io");

  const getResponse = await translateApi.fetch(request({}, { method: "GET" }));
  assert.equal(getResponse.status, 405);
});

test("reports provider errors and rate limits explicitly", async () => {
  mockProvider({}, 429);
  const rateLimitResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "Hello"
  }));
  assert.equal(rateLimitResponse.status, 429);
  assert.equal((await rateLimitResponse.json()).code, "rate_limited");

  mockProvider({ error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
  const authErrorResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "Hello"
  }));
  assert.equal(authErrorResponse.status, 502);
  assert.equal((await authErrorResponse.json()).code, "provider_auth_error");

  mockProvider({ error: { type: "not_found_error", message: "model not found" } }, 404);
  const modelErrorResponse = await translateApi.fetch(request({
    action: "translate",
    direction: "en-pt",
    text: "Hello"
  }));
  assert.equal(modelErrorResponse.status, 502);
  assert.equal((await modelErrorResponse.json()).code, "provider_model_not_found");
});
