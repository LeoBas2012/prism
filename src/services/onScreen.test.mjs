// Uso: node src/services/onScreen.test.mjs
import assert from "node:assert/strict";
import { shiftInto } from "./onScreen.ts";

assert.equal(shiftInto(100, 300, 390), 0);
assert.equal(shiftInto(-30, 260, 390), 38, "esce a sinistra");
assert.equal(shiftInto(200, 420, 390), -38, "esce a destra");
console.log("pannelli: ok");
