import test from "node:test";
import assert from "node:assert/strict";
import { isValidIsoDate } from "../src/utils/date";

test("accepts valid ISO calendar dates", () => {
  assert.equal(isValidIsoDate("2026-12-01"), true);
  assert.equal(isValidIsoDate("2024-02-29"), true);
  assert.equal(isValidIsoDate("2000-02-29"), true);
});

test("rejects impossible calendar dates", () => {
  assert.equal(isValidIsoDate("2026-02-29"), false);
  assert.equal(isValidIsoDate("2026-04-31"), false);
  assert.equal(isValidIsoDate("2026-13-01"), false);
  assert.equal(isValidIsoDate("2026-00-10"), false);
  assert.equal(isValidIsoDate("2026-12-00"), false);
});

test("rejects malformed or out-of-range dates", () => {
  assert.equal(isValidIsoDate("01.12.2026"), false);
  assert.equal(isValidIsoDate("2026-12"), false);
  assert.equal(isValidIsoDate("1899-12-31"), false);
  assert.equal(isValidIsoDate(""), false);
});
