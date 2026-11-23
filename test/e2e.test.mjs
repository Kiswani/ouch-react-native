/**
 * End-to-end smoke test for the React Native SDK.
 *
 * Sends a real report to the Astra Test ingest server when ASTRA_E2E_KEY is set
 * (pointing at a demo project). Skipped otherwise, so `npm test` in CI stays fast.
 *
 * Run:  ASTRA_E2E_KEY=pk_test_… node test/e2e.test.mjs
 *
 * This runs in plain Node (no React Native runtime), so it exercises the payload
 * shape, the HTTP call and the server's validation — the same surface the Flutter
 * and Android e2e tests cover.
 */
import assert from "node:assert/strict";

const key = process.env.ASTRA_E2E_KEY;
if (!key) {
  console.log("skip: set ASTRA_E2E_KEY to run the end-to-end test");
  process.exit(0);
}

const host = process.env.ASTRA_E2E_HOST ?? "https://astratest.dev";

// -- 1. Build a payload that mirrors what the SDK sends from a real app ----------

const payload = {
  key,
  description:
    "React Native SDK end-to-end check: promo code shows applied but the total does not change.",
  page: { url: "app://react-native/Checkout", title: "Checkout" },
  device: {
    platform: "ios",
    os: "iOS 18.0",
    browser: "React Native 0.76",
    viewport: "393 × 852",
    locale: "en-AE",
    appVersion: "9.9.0",
    build: "1",
  },
  console: [
    { level: "error", message: "Checkout failed: promo returned percent", at: Date.now() },
  ],
  network: [
    { method: "POST", url: "https://api.example.com/v1/cart", status: 500, durationMs: 2909, at: Date.now() },
  ],
  reporter: { email: "sdk-e2e@astratest.dev", name: "React Native SDK e2e" },
  testCaseRef: undefined,
  screenshot: undefined,
};

// -- 2. Send the build beacon (mirrors AstraTest.start with appVersion) ----------

const buildRes = await fetch(`${host}/v1/builds`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    key,
    platform: "ios",
    version: "9.9.0",
    build: "1",
    sdk: "react-native",
    sdkVersion: "0.1.1",
  }),
});
// Build endpoint may 409 if the build already exists — that's fine.
assert.ok(buildRes.status === 200 || buildRes.status === 201 || buildRes.status === 409,
  `build beacon returned ${buildRes.status}`);
console.log(`ok: build beacon ${buildRes.status}`);

// -- 3. Send the report --------------------------------------------------------

const res = await fetch(`${host}/v1/reports`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(payload),
});
const json = await res.json();
assert.ok(res.ok, `report failed ${res.status}: ${json.error ?? ""}`);
assert.ok(json.ref && json.ref.startsWith("AT-"), `expected AT- ref, got ${json.ref}`);
console.log(`ok: sent ${json.ref}`);
