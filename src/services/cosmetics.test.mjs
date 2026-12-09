// Ogni cornice e ogni effetto ha uno stile e una chiave valida per il database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DECORATIONS, EFFECTS, PARTICLES } from "./cosmetics.ts";

const css = readFileSync(new URL("../styles/index.css", import.meta.url), "utf8");
for (const key of Object.keys(DECORATIONS)) {
  assert.match(key, /^[a-z0-9]{1,20}$/, key);
  assert.ok(css.includes(`.deco-${key}`), `manca .deco-${key}`);
}
for (const key of Object.keys(EFFECTS)) {
  assert.match(key, /^[a-z0-9]{1,20}$/, key);
  assert.ok(css.includes(`.effect-${key}`), `manca .effect-${key}`);
}
for (const key of Object.keys(PARTICLES)) assert.ok(key in EFFECTS, `particelle di un effetto che non c'è: ${key}`);
console.log("cosmetics: ok");
