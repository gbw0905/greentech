import assert from "node:assert/strict";
import test from "node:test";
import { fitImages } from "../src/features/assistant/images.ts";
import { plainMath } from "../src/features/assistant/plain-math.ts";
import {
  countQuestion,
  FREE_QUESTIONS,
  questionsAsked,
} from "../src/features/assistant/questions.ts";
import { shiftWidths } from "../src/features/assistant/split-view.ts";

const picture = (id, size) => ({
  id,
  role: "user",
  parts: [
    { type: "file", mediaType: "image/jpeg", url: `data:image/jpeg;base64,${"A".repeat(size)}` },
    { type: "text", text: `Question ${id}` },
  ],
});
const images = (message) => message.parts.filter((part) => part.type === "file").length;

test("the newest images stay and the oldest give way when a chat gets too big to send", () => {
  const chat = [picture("a", 500), picture("b", 500), picture("c", 500)];
  const sent = fitImages(chat, 1500);
  assert.deepEqual(sent.map(images), [0, 1, 1]);
  assert.deepEqual(
    sent.map((message) => message.id),
    ["a", "b", "c"],
  );
  assert.equal(sent[0].parts.at(-1).text, "Question a");
  assert.equal(images(chat[0]), 1, "the chat on screen keeps its images");
});

test("a chat that fits is sent unchanged", () => {
  const chat = [picture("a", 10), picture("b", 10)];
  assert.deepEqual(fitImages(chat), chat);
});

test("chemical formulas read as plain text and prices are left alone", () => {
  assert.equal(
    plainMath("grams of $\\text{CO}_2$ equivalent ($\\text{gCO}_2\\text{e/MJ}$)"),
    "grams of CO₂ equivalent (gCO₂e/MJ)",
  );
  assert.equal(plainMath("$\\sim 50 \\text{ gCO}_2$, $\\le 5\\%$"), "~ 50 gCO₂, ≤ 5%");
  assert.equal(plainMath("between $50 and $75 per ton"), "between $50 and $75 per ton");
});

test("split screen moves the widths in media queries and nothing else", () => {
  assert.equal(shiftWidths("(max-width: 900px)", 400), "(max-width: 1300px)");
  assert.equal(shiftWidths("(width >= 48rem)", 400), "(width >= 1168px)");
  assert.equal(
    shiftWidths("(max-height: 850px) and (min-width: 621px)", 400),
    "(max-height: 850px) and (min-width: 1021px)",
  );
  assert.equal(
    shiftWidths("(prefers-reduced-motion: reduce)", 400),
    "(prefers-reduced-motion: reduce)",
  );
});

test("free questions are counted per member and per day", () => {
  const saved = new Map();
  globalThis.localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  try {
    assert.equal(questionsAsked("a"), 0);
    for (let i = 0; i < FREE_QUESTIONS; i += 1) countQuestion("a", 1);
    assert.equal(questionsAsked("a"), 10);
    assert.equal(questionsAsked("b"), 0);
    assert.equal(countQuestion("a", -1), 9);
    const [key] = saved.keys();
    saved.set(key, JSON.stringify({ day: "Mon Jan 01 2024", count: 10 }));
    assert.equal(questionsAsked("a"), 0);
  } finally {
    delete globalThis.localStorage;
  }
});
