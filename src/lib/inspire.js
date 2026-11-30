import { dateKey } from "./dates.js";

import { VERSES, QUOTES, DISCIPLINE } from "./picks.js";

/* ------------------------------------------------------------------
   Daily Quran verse
   - Only from VERSES (picks.js): hand-picked verses that make sense on their own and motivate.
   - Source of the text: api.alquran.cloud (Arabic Uthmani text + Sahih International English).
   - Each day maps to one verse through a seeded shuffle of the list, so the order is random and no
     verse repeats until the whole list has been shown. Then a new shuffle (new seed) starts.
------------------------------------------------------------------- */
const IN_LIST = new Set(VERSES);
const EPOCH = new Date(2026, 10, 24); // day 0 = 24 Nov 2026

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const permCache = new Map();
function permutation(cycle) {
  if (permCache.has(cycle)) return permCache.get(cycle);
  const rand = mulberry32(0x9e3779b1 ^ (cycle * 0x85ebca6b));
  const arr = [...VERSES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  permCache.set(cycle, arr);
  return arr;
}

export function ayahNumberFor(date) {
  const day = Math.round(
    (new Date(date.getFullYear(), date.getMonth(), date.getDate()) - EPOCH) / 86400000
  );
  const d = Math.max(0, day);
  return permutation(Math.floor(d / VERSES.length))[d % VERSES.length];
}

const VERSE_KEY = "mfs-verse-v1";

export async function loadDailyVerse(date = new Date()) {
  const key = dateKey(date);
  try {
    const cached = JSON.parse(localStorage.getItem(VERSE_KEY) || "null");
    if (cached && cached.date === key && IN_LIST.has(cached.number)) return cached;
  } catch {
    /* ignore */
  }
  // the day's verse, unless it was already shown (e.g. through "New verse"), then a random unseen one
  let n = ayahNumberFor(date);
  if (seenVerses().has(n)) n = randomUnseen();
  const verse = await fetchVerse(n, key);
  markSeen(verse.number);
  saveCurrent(verse);
  return verse;
}

// "New verse" button: a random verse never shown before; it stays for the rest of the day.
export async function newVerse(date = new Date()) {
  const verse = await fetchVerse(randomUnseen(), dateKey(date));
  markSeen(verse.number);
  saveCurrent(verse);
  return verse;
}

const SEEN_VERSES = "mfs-verse-seen-v1";
function seenVerses() {
  try {
    return new Set(JSON.parse(localStorage.getItem(SEEN_VERSES) || "[]"));
  } catch {
    return new Set();
  }
}
function markSeen(n) {
  const seen = seenVerses();
  seen.add(n);
  try {
    localStorage.setItem(SEEN_VERSES, JSON.stringify([...seen]));
  } catch {
    /* ignore */
  }
}
// a random listed verse not shown yet; once every listed verse has been shown, a new round starts
function randomUnseen() {
  let seen = seenVerses();
  let fresh = VERSES.filter((n) => !seen.has(n));
  if (!fresh.length) {
    seen = new Set();
    try {
      localStorage.setItem(SEEN_VERSES, "[]");
    } catch {
      /* ignore */
    }
    fresh = VERSES;
  }
  return fresh[Math.floor(Math.random() * fresh.length)];
}
function saveCurrent(verse) {
  try {
    localStorage.setItem(VERSE_KEY, JSON.stringify(verse));
  } catch {
    /* ignore */
  }
}

async function fetchVerse(n, key) {
  const res = await fetch(`https://api.alquran.cloud/v1/ayah/${n}/editions/quran-uthmani,en.sahih`);
  if (!res.ok) throw new Error(`Quran service answered ${res.status}`);
  const json = await res.json();
  const [ar, en] = json.data;
  if (!ar || !en || ar.number !== n || en.number !== n) throw new Error("Unexpected verse data");

  let arabic = ar.text;
  // The first verse of each surah (except Al-Fatiha) carries the Bismillah prefix in this edition.
  if (ar.numberInSurah === 1 && ar.surah.number !== 1 && arabic.startsWith("بِسْمِ")) {
    arabic = arabic.split(" ").slice(4).join(" ");
  }
  return {
    date: key,
    number: n,
    arabic,
    english: en.text,
    surahNumber: ar.surah.number,
    surahEnglish: ar.surah.englishName,
    surahMeaning: ar.surah.englishNameTranslation,
    surahArabic: ar.surah.name,
    ayah: ar.numberInSurah,
  };
}

/* ------------------------------------------------------------------
   Motivational quote
   - Only from QUOTES (picks.js): a fixed, checked list (no download, so nothing new can slip in).
   - A new random quote every time the app opens (or on "New quote").
   - Never repeats until every quote has been shown; then a fresh random round starts
     (the last one shown is never first in the new round).
------------------------------------------------------------------- */
const SEEN_KEY = "mfs-quotes-seen-v1";

export const nextQuote = async () => nextFrom(QUOTES, SEEN_KEY);
// discipline quotes: same rules, their own list and their own "already shown" memory
export const nextDiscipline = async () => nextFrom(DISCIPLINE, "mfs-discipline-seen-v1");

function nextFrom(pool, key) {
  let seen;
  try {
    seen = JSON.parse(localStorage.getItem(key) || "{}");
  } catch {
    seen = {};
  }
  const ids = new Set(seen.ids || []);
  let fresh = pool.filter((q) => !ids.has(q.id));
  if (!fresh.length) {
    // every quote has been shown: new round, but never repeat the last one straight away
    ids.clear();
    fresh = pool.filter((q) => q.id !== seen.last);
  }
  const pick = fresh[Math.floor(Math.random() * fresh.length)];
  ids.add(pick.id);
  try {
    localStorage.setItem(key, JSON.stringify({ ids: [...ids], last: pick.id }));
  } catch {
    /* ignore */
  }
  return pick;
}
