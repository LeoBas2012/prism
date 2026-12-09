import assert from "node:assert/strict";
import { highlight } from "./highlight.ts";

const kinds = (code, lang) => highlight(code, lang).filter((t) => t.type !== "plain").map((t) => `${t.type}:${t.text}`);
assert.deepEqual(kinds("const a = 'x'; // ciao", "js"), ["keyword:const", "string:'x'", "comment:// ciao"]);
assert.deepEqual(kinds("x = 3.5 # nota", "py"), ["number:3.5", "comment:# nota"]);
assert.deepEqual(kinds("SELECT id FROM t -- tutti", "sql"), ["keyword:SELECT", "keyword:FROM", "comment:-- tutti"]);
// In Python "//" non è un commento; in JS "#" non lo è.
assert.deepEqual(kinds("a // b", "py"), []);
assert.deepEqual(kinds("# titolo", "js"), []);
// Stringa non chiusa e commento di blocco non chiuso: non si blocca.
assert.deepEqual(kinds("let s = 'aperta", "ts"), ["keyword:let", "string:'aperta"]);
assert.deepEqual(kinds("/* aperto", "c"), ["comment:/* aperto"]);
// Il testo ricomposto è identico all'originale.
const sample = "function f(a) {\n  return `x ${a}` + 1; // fine\n}\n";
assert.equal(highlight(sample, "js").map((t) => t.text).join(""), sample);
// Parole dentro altre parole non sono parole chiave; testi enormi restano interi.
assert.deepEqual(kinds("constant iffy", "js"), []);
const big = "a ".repeat(20_001);
assert.equal(highlight(big, "js").length, 1);
console.log("highlight: ok");
