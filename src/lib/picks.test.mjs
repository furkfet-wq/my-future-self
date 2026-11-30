import { test } from "node:test";
import assert from "node:assert/strict";
import { VERSES, QUOTES } from "./picks.js";
import { ayahNumberFor } from "./inspire.js";

test("verse list: unique real verse numbers, every day's verse comes from it", () => {
  assert.ok(VERSES.length >= 150);
  assert.equal(new Set(VERSES).size, VERSES.length, "no duplicates");
  for (const n of VERSES) assert.ok(Number.isInteger(n) && n >= 1 && n <= 6236, `bad verse number ${n}`);
  const list = new Set(VERSES);
  const seen = new Set();
  for (let i = 0; i < VERSES.length; i++) {
    const n = ayahNumberFor(new Date(2026, 10, 24 + i));
    assert.ok(list.has(n));
    seen.add(n);
  }
  assert.equal(seen.size, VERSES.length, "one full round shows every verse once");
});

test("quote list: unique, short, and none from the left-out authors", () => {
  const banned = ["Henry Ford", "Alexander the Great", "Napoleon Hill", "George S. Patton", "Woody Allen"];
  assert.ok(QUOTES.length >= 100);
  assert.equal(new Set(QUOTES.map((q) => q.id)).size, QUOTES.length);
  for (const q of QUOTES) {
    assert.ok(q.text && q.author, q.id);
    assert.ok(!banned.includes(q.author), q.author);
    assert.ok(q.text.split(/\s+/).length <= 30, q.id);
    assert.ok(!/�/.test(q.text + q.author), `broken letters in ${q.id}`);
  }
});

test("discipline quotes: unique, short, none from the left-out authors", async () => {
  const { DISCIPLINE, QUOTES } = await import("./picks.js");
  const banned = ["Henry Ford", "Alexander the Great", "Napoleon Hill", "George S. Patton", "Woody Allen"];
  assert.ok(DISCIPLINE.length >= 30);
  assert.equal(new Set(DISCIPLINE.map((q) => q.id)).size, DISCIPLINE.length);
  assert.equal(new Set(DISCIPLINE.map((q) => q.text)).size, DISCIPLINE.length, "no repeated quote");
  const motivation = new Set(QUOTES.map((q) => q.text));
  for (const q of DISCIPLINE) {
    assert.ok(q.text && q.author && q.about, q.id);
    assert.ok(!banned.includes(q.author), q.author);
    assert.ok(q.text.split(/\s+/).length <= 30, q.id);
    assert.ok(!motivation.has(q.text), `${q.id} is also a motivation quote`);
  }
});
