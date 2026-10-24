import test from "node:test";
import assert from "node:assert/strict";

test("Environment Configuration Invariants", async () => {
  const { env } = await import("../src/config/env.ts");

  assert.ok(env, "env config must be defined");
  assert.ok(["development", "staging", "production"].includes(env.env), "Valid environment type");
  assert.ok(["web", "mobile"].includes(env.target), "Valid target type");
  assert.ok(typeof env.isMobile === "boolean", "isMobile must be boolean");
  assert.ok(typeof env.isWeb === "boolean", "isWeb must be boolean");
  assert.ok(env.supabase.url, "Supabase URL must be present");
  assert.ok(env.supabase.anonKey, "Supabase Anon Key must be present");
});

test("Environment Security Boundary", async () => {
  const { getServerConfig } = await import("../src/config/env.ts");

  // In Node server environment, getServerConfig must return server config object
  const serverConfig = getServerConfig();
  assert.ok(serverConfig, "Server config must be accessible in server context");
  assert.equal(typeof serverConfig.serviceRoleKey, "string", "serviceRoleKey must be string");

  // Simulate client browser context by defining global window
  globalThis.window = {};
  assert.throws(
    () => getServerConfig(),
    /Security Violation/,
    "getServerConfig must throw when called in client context"
  );
  delete globalThis.window;
});

test("Supabase Health Diagnostic Probe", async () => {
  const { checkSupabaseHealth } = await import("../src/lib/supabase/health.ts");

  const report = await checkSupabaseHealth();
  assert.ok(report, "Health report must be returned");
  assert.ok(["CONNECTED", "MOCK_DEVELOPMENT", "UNREACHABLE"].includes(report.status), "Valid status");
  assert.ok(report.timestamp, "Timestamp must be present");
  assert.ok(typeof report.latencyMs === "number", "Latency must be a number");
});

test("Domain Error Classes & Status Codes", async () => {
  const {
    AppError,
    AuthError,
    PermissionError,
    ValidationError,
    SyncConflictError,
    normalizeError,
  } = await import("../src/lib/errors.ts");

  const appErr = new AppError("Generic app error", "TEST_CODE", 400);
  assert.equal(appErr.statusCode, 400);
  assert.equal(appErr.code, "TEST_CODE");

  const authErr = new AuthError("Session expired");
  assert.equal(authErr.statusCode, 401);
  assert.equal(authErr.code, "AUTH_ERROR");

  const permErr = new PermissionError();
  assert.equal(permErr.statusCode, 403);

  const valErr = new ValidationError("Invalid coordinates", { field: "latitude" });
  assert.equal(valErr.statusCode, 422);
  assert.equal(valErr.details?.field, "latitude");

  const conflictErr = new SyncConflictError();
  assert.equal(conflictErr.statusCode, 409);

  const normalized = normalizeError("Plain string error");
  assert.ok(normalized instanceof AppError);
  assert.equal(normalized.message, "Plain string error");
});

test("Logger PII and Secret Redaction", async () => {
  const { logger } = await import("../src/lib/logger.ts");

  // Capture console output to verify redaction
  const originalInfo = console.info;
  let loggedOutput = "";
  console.info = (msg) => {
    loggedOutput = msg;
  };

  try {
    logger.info("Test login event", {
      username: "mayank.raj",
      password: "SuperSecretPassword123",
      token: "eyJhbGciOi...",
      apiKey: "secret_live_xyz",
    });

    assert.ok(loggedOutput.includes("mayank.raj"), "Non-sensitive username preserved");
    assert.ok(!loggedOutput.includes("SuperSecretPassword123"), "Password must be redacted");
    assert.ok(!loggedOutput.includes("eyJhbGciOi..."), "Token must be redacted");
    assert.ok(loggedOutput.includes("[REDACTED]"), "Redacted placeholder must appear");
  } finally {
    console.info = originalInfo;
  }
});
