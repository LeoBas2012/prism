// Uso: node src/services/gemini.test.mjs
import assert from "node:assert/strict";
import { answerIn, conversation, lineOf, questionIn, turns } from "../../supabase/functions/gemini/parse.ts";
import { PRISM_HELP } from "../../supabase/functions/gemini/prism.ts";

assert.equal(questionIn("@gemini che ora è a Tokyo?"), "che ora è a Tokyo?");
assert.equal(questionIn("  @Gemini, ciao"), "ciao");
for (const no of ["@gemini", "@geminix ciao", "chiedi a @gemini"]) assert.equal(questionIn(no), null, no);
assert.equal(answerIn({ candidates: [{ content: { parts: [{ text: "penso", thought: true }, { text: "Ciao" }] } }] }), "Ciao");
assert.equal(answerIn({ promptFeedback: {} }), null);
assert.equal(answerIn({ candidates: [{ content: { parts: [{ text: "a".repeat(5000) }] } }] }).length, 4000);

// Contesto: chi ha detto cosa, e il messaggio a cui si risponde.
assert.deepEqual(lineOf("Anna", "guarda ![foto](https://x.it/a.png)\n\n  ok"), { who: "Anna", text: "guarda ![foto] ok".replace("![foto]", "[foto]") });
const text = conversation({ history: [lineOf("Anna", "ciao"), lineOf("Marco", "la Terra è piatta")], replied: lineOf("Marco", "la Terra è piatta"), asker: "Luca", question: "è vero?" });
assert.match(text, /\[Anna\]: ciao\n\[Marco\]: la Terra è piatta/);
assert.match(text, /Luca sta rispondendo, scritto da Marco: "la Terra è piatta"/);
assert.ok(text.endsWith("Domanda di Luca: è vero?"));
// Troppo lungo: restano i messaggi più nuovi, la domanda c'è sempre.
const long = conversation({ history: Array.from({ length: 50 }, (_, i) => lineOf("A", `${i} ${"x".repeat(300)}`)), replied: null, asker: "L", question: "q" }, 2000);
assert.ok(long.length <= 2100 && long.includes("49 x") && !long.includes("\n0 x") && long.endsWith("Domanda di L: q"));
// Dialogo con il contatto: turni alternati, si parte da un turno dell'utente.
assert.deepEqual(turns([{ bot: true, text: "ciao, sono Gemini" }, { bot: false, text: "a" }, { bot: false, text: "b" }, { bot: true, text: "ok" }], "e ora?"), [
  { role: "user", parts: [{ text: "a\nb" }] },
  { role: "model", parts: [{ text: "ok" }] },
  { role: "user", parts: [{ text: "e ora?" }] },
]);
assert.deepEqual(turns([], "ciao"), [{ role: "user", parts: [{ text: "ciao" }] }]);
// Le istruzioni su Prism citano le funzioni vere dell'app.
for (const word of ["/dado", "Ctrl+K", "codice invito", "Prism Official", "community", "Importare da Discord"]) assert.ok(PRISM_HELP.includes(word), word);
console.log("gemini: ok");
