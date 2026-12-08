// Uso: node src/services/gemini.test.mjs
import assert from "node:assert/strict";
import { answerIn, questionIn } from "../../supabase/functions/gemini/parse.ts";

assert.equal(questionIn("@gemini che ora è a Tokyo?"), "che ora è a Tokyo?");
assert.equal(questionIn("  @Gemini, ciao"), "ciao");
for (const no of ["@gemini", "@geminix ciao", "chiedi a @gemini"]) assert.equal(questionIn(no), null, no);
assert.equal(answerIn({ candidates: [{ content: { parts: [{ text: "penso", thought: true }, { text: "Ciao" }] } }] }), "Ciao");
assert.equal(answerIn({ promptFeedback: {} }), null);
assert.equal(answerIn({ candidates: [{ content: { parts: [{ text: "a".repeat(5000) }] } }] }).length, 4000);
console.log("gemini: ok");
